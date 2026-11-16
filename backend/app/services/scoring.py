"""Score one validated application with the champion that was loaded once at start-up.

This is the pure-Python scoring service behind ``POST /api/predict`` (route: ``app/routers/predict.py``). It
never loads the model: callers pass the ``LoadedModel`` held on ``app.state.model`` (see
``app.services.model_service.get_loaded_model``). For one application it:

1. fills in absent nullable fields as ``None`` (the schema lets them be omitted) and refuses an absent
   required field;
2. builds the A2 features and scores through ``model.bundle.score_records`` (score rounded to 12 dp);
3. picks the full-precision threshold for the FPR budget and applies the A2 rule ``score >= threshold``;
4. returns the label, the display threshold (12 dp), the model version, the UTC time and the
   decision-support notice. The factors come from a pluggable provider: the API route passes
   ``app.services.explain.top_factors``; the default (``no_factors``) returns an empty list.

The service holds no application values after it returns (NFR004).

Thread safety: FastAPI runs sync handlers in a thread pool, so two requests can score at once. That is
safe without a lock: the pipeline steps (``FeatureScreen``, ``NativeFrame``) only read attributes set at
fit time in ``transform``, the feature functions build new frames, and CatBoost prediction on a fitted
model is a read-only operation that CatBoost supports from several threads.
"""

from __future__ import annotations

import json
import secrets
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

from app.services.model_service import MODEL_VERSION
from model.bundle import RAW_FIELDS, LoadedModel, score_records
from model.validation import SCHEMA_PATH

#: Decision-support notice returned with every result (text fixed by docs/api-contract.md, OOS03).
NOTICE = (
    "Decision support only. The model score does not approve, reject or block an application; "
    "a fraud analyst decides."
)
LABEL_REVIEW = "Needs review"
LABEL_BELOW = "Below review threshold"
#: Decimals used for the score and the displayed threshold (bundle ``prediction_decimals``).
DISPLAY_DECIMALS = 12

#: A factor provider takes the loaded model and the full 26-field application and returns factor dicts
#: ``{field, label, direction, contribution}``; ``app.services.explain.top_factors`` is the CatBoost one.
FactorProvider = Callable[[LoadedModel, Mapping[str, Any]], list[dict[str, Any]]]


def no_factors(model: LoadedModel, application: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Default factor provider for callers that do not need explanations: returns an empty list."""
    return []


@dataclass(frozen=True)
class ScoreResult:
    """The outcome of scoring one application; matches ``PredictResponse`` and holds no input values."""

    id: str
    score: float
    threshold: float
    fpr_budget: float
    label: str
    # Required, so a result can never leave without its UTC scoring time.
    scored_at: str
    factors: list[dict[str, Any]] = field(default_factory=list)
    model_version: str = MODEL_VERSION
    notice: str = NOTICE

    def to_dict(self) -> dict[str, Any]:
        """Plain dict for the API response and the history store."""
        return asdict(self)


@lru_cache(maxsize=1)
def nullable_fields() -> frozenset[str]:
    """Names of the fields that ``schema.json`` marks nullable (read once)."""
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    return frozenset(item["name"] for item in schema["fields"] if item.get("nullable"))


def complete_application(application: Mapping[str, Any]) -> dict[str, Any]:
    """Return the 26 model fields in model order, with absent nullable fields set to ``None``.

    An absent nullable field means "not recorded", exactly like an explicit ``null``; both reach the
    model as missing values. Keys outside the 26 fields are dropped here because validation (K05) has
    already rejected them, and protected attributes must never reach the model (OOS07).

    Raises:
        ValueError: If a required (non-nullable) field is absent.
    """
    nullable = nullable_fields()
    missing = [name for name in RAW_FIELDS if name not in application and name not in nullable]
    if missing:
        raise ValueError(f"Missing required fields: {', '.join(missing)}")
    return {name: application.get(name) for name in RAW_FIELDS}


def label_for(score: float, threshold: float) -> str:
    """Review label under the A2 rule: ``Needs review`` when ``score >= threshold``."""
    return LABEL_REVIEW if score >= threshold else LABEL_BELOW


def new_prediction_id() -> str:
    """Random, non-sequential id for a result, e.g. ``p_3f9a1c2b7d10``."""
    return "p_" + secrets.token_hex(6)


def score_application(
    model: LoadedModel,
    application: Mapping[str, Any],
    fpr_budget: float = 0.05,
    factor_provider: FactorProvider = no_factors,
) -> ScoreResult:
    """Score one validated application at the chosen FPR budget.

    Args:
        model: The champion loaded once at start-up (``app.state.model``).
        application: The validated 26 fields; nullable fields may be ``None`` or absent.
        fpr_budget: 0.05 (headline) or 0.01.
        factor_provider: Builds the top factors; defaults to an empty list.

    Returns:
        A ``ScoreResult`` with the score (12 dp), display threshold, label, factors, model version,
        UTC time and notice.

    Raises:
        ValueError: For an unsupported budget or an absent required field.
    """
    # Look the threshold up first so a bad budget fails before any scoring work.
    threshold = model.threshold(fpr_budget)
    record = complete_application(application)
    score = float(score_records(model, [record])[0])
    # Compare with the full-precision bundle threshold (as A2 did); only the shown value is rounded.
    label = label_for(score, threshold)
    return ScoreResult(
        id=new_prediction_id(),
        score=score,
        threshold=round(threshold, DISPLAY_DECIMALS),
        fpr_budget=float(fpr_budget),
        label=label,
        factors=list(factor_provider(model, record)),
        model_version=MODEL_VERSION,
        scored_at=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        notice=NOTICE,
    )
