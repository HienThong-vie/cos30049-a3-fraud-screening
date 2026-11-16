"""Chart statistics service: loads the committed aggregate files once and slices them per request.

The three JSON files in ``backend/data/`` hold counts only (no rows). They are read once through a
cached loader, so a request never touches the disk. Rates are percentages, and intervals are 95%
Wilson intervals, the same formula the build script and the A2 EDA use.
"""

import copy
import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi.exceptions import RequestValidationError

from app.schemas.stats import (
    CategoryStats,
    LevelRow,
    MonthCount,
    MonthlyStats,
    OverallRate,
    ScoreDistributionStats,
    StatsFeature,
)

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
CHARTS = ("monthly", "category", "score_distribution")
FILES = {"monthly": "monthly.json", "category": "category_by_month.json", "score_distribution": "score_distribution.json"}
DEFAULT_CATEGORY_MONTHS = (0, 5)
MAX_MONTH = 7
RATE_DP = 6  # same precision as the data files
THRESHOLD_DP = 12  # keeps 0.300830880968 and 0.567526347484 exact for the client


@lru_cache(maxsize=None)
def _load(chart: str) -> dict[str, Any]:
    """Read one aggregate file (cached, so it is parsed once per process).

    Args:
        chart: A name from ``CHARTS``.

    Returns:
        The parsed JSON. Callers must not mutate it.
    """
    with open(DATA_DIR / FILES[chart], encoding="utf-8") as handle:
        return json.load(handle)


def preload() -> None:
    """Parse all three files now so the first request is as fast as later ones."""
    for chart in CHARTS:
        _load(chart)


def wilson(frauds: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """95% Wilson interval for a proportion (same formula as the build script and A2 ``wilson_ci``).

    Args:
        frauds: Number of positive cases.
        n: Number of cases (must be above zero).
        z: Normal quantile; 1.96 gives 95%.

    Returns:
        ``(low, high)`` as fractions.
    """
    p = frauds / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return centre - half, centre + half


def _query_error(field: str, msg: str) -> RequestValidationError:
    """Build a 422 error in FastAPI's ``{loc, msg, type}`` shape for a query parameter."""
    return RequestValidationError([{"loc": ("query", field), "msg": msg, "type": "value_error"}])


def parse_months(raw: str | None, default: tuple[int, int] | None) -> tuple[int, int] | None:
    """Validate the ``months=a-b`` query value.

    Args:
        raw: The raw query string or None.
        default: Value to use when ``raw`` is None.

    Returns:
        ``(start, end)``, or ``default`` when nothing was given.

    Raises:
        RequestValidationError: If it is not two whole numbers 0-7 with start <= end.
    """
    if raw is None:
        return default
    parts = raw.split("-")
    if len(parts) == 2 and all(p.isascii() and p.isdigit() for p in parts):
        start, end = int(parts[0]), int(parts[1])
        if 0 <= start <= end <= MAX_MONTH:
            return start, end
    raise _query_error("months", "months must look like 0-5, with 0 <= start <= end <= 7.")


def get_monthly(months: tuple[int, int] | None) -> MonthlyStats:
    """Return the monthly fraud-rate chart, optionally trimmed to a month range.

    Args:
        months: Inclusive range, or None for all eight months.

    Returns:
        The ``MonthlyStats`` response.
    """
    data = copy.deepcopy(_load("monthly"))
    if months:
        data["rows"] = [r for r in data["rows"] if months[0] <= r["month"] <= months[1]]
    return MonthlyStats.model_validate(data)


def get_category(feature: str | None, months: tuple[int, int]) -> CategoryStats:
    """Return the category chart for one feature over a month range.

    Args:
        feature: Feature name, or None to list the features only.
        months: Inclusive month range.

    Returns:
        The ``CategoryStats`` response.

    Raises:
        RequestValidationError: If ``feature`` is not one of the listed features.
    """
    data = _load("category")
    # The file nests levels and by_month per feature; the listing keeps only name, label and kind.
    features = [StatsFeature(name=f["name"], label=f["label"], kind=f["kind"]) for f in data["features"]]
    base = {"chart": "category", "version": data["version"], "unit": "percent", "months": list(months), "features": features}
    if feature is None:
        return CategoryStats(**base)
    chosen = next((f for f in data["features"] if f["name"] == feature), None)
    if chosen is None:
        names = ", ".join(f["name"] for f in data["features"])
        raise _query_error("feature", f"feature must be one of {names}.")

    levels: list[LevelRow] = []
    by_month: dict[str, list[MonthCount]] = {}
    total_n = total_f = 0
    numeric = chosen["kind"] in ("binary", "ordinal")  # stored as text in the file, sent as numbers
    for level in chosen["levels"]:
        rows = [r for r in chosen["by_month"][level] if months[0] <= r["month"] <= months[1]]
        by_month[level] = [MonthCount(**r) for r in rows]
        n, frauds = sum(r["n"] for r in rows), sum(r["frauds"] for r in rows)
        total_n, total_f = total_n + n, total_f + frauds
        if n == 0:
            continue  # a level with no applications in the range has no rate to plot
        low, high = wilson(frauds, n)
        levels.append(LevelRow(
            level=int(level) if numeric else level, n=n, frauds=frauds, rate=round(frauds / n * 100, RATE_DP),
            ci_low=round(low * 100, RATE_DP), ci_high=round(high * 100, RATE_DP),
        ))
    overall = OverallRate(n=total_n, frauds=total_f, rate=round(total_f / total_n * 100, RATE_DP))
    return CategoryStats(**base, feature=feature, overall=overall, levels=levels, by_month=by_month)


def get_score_distribution() -> ScoreDistributionStats:
    """Return the score histogram with thresholds rounded to 12 decimal places.

    Returns:
        The ``ScoreDistributionStats`` response.
    """
    data = copy.deepcopy(_load("score_distribution"))
    for entry in data["thresholds"].values():
        entry["value"] = round(entry["value"], THRESHOLD_DP)
    return ScoreDistributionStats.model_validate(data)
