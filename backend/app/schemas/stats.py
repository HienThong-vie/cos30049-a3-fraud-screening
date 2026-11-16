"""Response models for ``GET /api/stats/{chart}``: aggregate chart data only, never rows.

Shapes, field names and units follow the chart plan (task T02, ``.a3/design/chart-plan.md``).
Rates are percentages, as in the A2 EDA tables. Each response carries ``chart`` so a client
can tell which of the three shapes it received.
"""

from typing import Literal

from pydantic import BaseModel, Field


class MonthlyRow(BaseModel):
    """Fraud rate for one month with its 95% Wilson interval."""

    month: int = Field(ge=0, le=7)
    n: int = Field(description="Applications in the month.")
    frauds: int = Field(description="Fraud cases in the month.")
    rate: float = Field(description="Fraud rate in percent.")
    ci_low: float = Field(description="Lower 95% Wilson bound, percent.")
    ci_high: float = Field(description="Upper 95% Wilson bound, percent.")


class MonthlyStats(BaseModel):
    """``GET /api/stats/monthly`` (chart 1)."""

    chart: Literal["monthly"]
    version: str
    source: str
    generated_at: str = Field(description="ISO 8601 build time of the data file.")
    unit: Literal["percent"]
    ci: str = Field(examples=["95% Wilson"])
    dev_months: list[int] = Field(description="[first, last] development month, e.g. [0, 5].")
    test_months: list[int] = Field(description="[first, last] test month, e.g. [6, 7].")
    rows: list[MonthlyRow]


class StatsFeature(BaseModel):
    """One feature offered by the category chart (never a protected field)."""

    name: str
    label: str
    kind: Literal["category", "binary", "ordinal"]


class OverallRate(BaseModel):
    """Overall fraud rate over the selected months."""

    n: int
    frauds: int
    rate: float = Field(description="Percent.")


class LevelRow(BaseModel):
    """Fraud rate for one level of the chosen feature."""

    level: str | int = Field(description="Level code; binary and ordinal features use numbers.")
    n: int
    frauds: int
    rate: float = Field(description="Percent.")
    ci_low: float
    ci_high: float


class MonthCount(BaseModel):
    """Counts for one level in one month, so the client can re-filter offline."""

    month: int = Field(ge=0, le=7)
    n: int
    frauds: int


class CategoryStats(BaseModel):
    """``GET /api/stats/category`` (chart 2).

    When ``feature`` is omitted only ``features`` is filled; ``feature``, ``overall``,
    ``levels`` and ``by_month`` are then null or empty.
    """

    chart: Literal["category"]
    version: str
    unit: Literal["percent"]
    feature: str | None = None
    months: list[int] = Field(description="[first, last] month used; default [0, 5].")
    features: list[StatsFeature]
    overall: OverallRate | None = None
    levels: list[LevelRow] = Field(default_factory=list)
    by_month: dict[str, list[MonthCount]] = Field(default_factory=dict, description="Level -> per-month counts.")


class ThresholdCounts(BaseModel):
    """Flagged counts at one review threshold on the test sample."""

    value: float = Field(description="Review threshold.")
    tp: int = Field(description="Frauds at or above the threshold.")
    fp: int = Field(description="Legitimate cases at or above the threshold.")
    flagged: int = Field(description="tp + fp.")


class ScoreClasses(BaseModel):
    """Per-bin counts by class, aligned with ``bin_edges``."""

    fraud: list[int]
    legit: list[int]


class ScoreDistributionStats(BaseModel):
    """``GET /api/stats/score_distribution`` (chart 3)."""

    chart: Literal["score_distribution"]
    version: str
    source: str
    sample_rows: int
    bin_edges: list[float] = Field(description="Bin edges 0 to 1 (41 edges for 40 bins).")
    y_scale: Literal["log", "linear"]
    classes: ScoreClasses
    thresholds: dict[str, ThresholdCounts] = Field(description="Keyed by budget: '0.05' and '0.01'.")


#: Union returned by the stats route; ``chart`` tells the client which one it got.
StatsResponse = MonthlyStats | CategoryStats | ScoreDistributionStats
