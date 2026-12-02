"""Score one validated application with the champion loaded once at start-up (behind ``POST /api/predict``).

Steps: fill absent nullable fields with ``None``, score through ``model.bundle.score_records`` (12 dp), apply
the A2 rule ``score >= threshold`` with the full-precision threshold, and return the label, display threshold,
model version, UTC time and notice. Factors come from a provider: the route passes
``app.services.explain.top_factors``; the default returns none. No application values are kept (NFR004).

Thread safety: FastAPI runs sync handlers in a thread pool, so two requests can score at once. No lock is
needed: ``FeatureScreen`` and ``NativeFrame`` only read fit-time attributes, the feature functions build new
frames, and CatBoost prediction on a fitted model is read-only and thread-safe.
"""

from __future__ import annotations

import secrets
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

from app.services.model_service import MODEL_VERSION
from model.bundle import RAW_FIELDS, LoadedModel, score_records
from model.validation import load_fields

#: Decision-support notice returned with every result (text fixed by docs/api-contract.md, OOS03).
NOTICE = (
    "Decision support only. The model score does not approve, reject or block an application; "
    "a fraud analyst decides."
)
LABEL_REVIEW = "Needs review"
LABEL_BELOW = "Below review threshold"
#: Decimals of the score and the displayed threshold (bundle ``prediction_decimals``).
DISPLAY_DECIMALS = 12

#: ``(model, 26-field application) -> [{field, label, direction, contribution}]``.
FactorProvider = Callable[[LoadedModel, Mapping[str, Any]], list[dict[str, Any]]]


def no_factors(model: LoadedModel, application: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Default factor provider: no explanations."""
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
    """Names of the fields ``schema.json`` marks nullable."""
    return frozenset(name for name, spec in load_fields().items() if spec.get("nullable"))


def complete_application(application: Mapping[str, Any]) -> dict[str, Any]:
    """The 26 fields in model order, absent nullable fields as ``None``; ``ValueError`` if a required one is absent.

    Other keys are dropped: validation has already refused them, and protected attributes must never reach
    the model (OOS07).
    """
    nullable = nullable_fields()
    missing = [name for name in RAW_FIELDS if name not in application and name not in nullable]
    if missing:
        raise ValueError(f"Missing required fields: {', '.join(missing)}")
    return {name: application.get(name) for name in RAW_FIELDS}


def label_for(score: float, threshold: float) -> str:
    """Review label under the A2 rule: ``Needs review`` when ``score >= threshold``."""
    return LABEL_REVIEW if score >= threshold else LABEL_BELOW


def score_application(
    model: LoadedModel,
    application: Mapping[str, Any],
    fpr_budget: float = 0.05,
    factor_provider: FactorProvider = no_factors,
) -> ScoreResult:
    """Score one validated application at the chosen FPR budget; ``ValueError`` for a bad budget or field."""
    # Look the threshold up first so a bad budget fails before any scoring work.
    threshold = model.threshold(fpr_budget)
    record = complete_application(application)
    score = float(score_records(model, [record])[0])
    return ScoreResult(
        id="p_" + secrets.token_hex(6),  # random, non-sequential
        score=score,
        # Only the shown threshold is rounded; the label uses the full-precision one (as A2 did).
        threshold=round(threshold, DISPLAY_DECIMALS),
        fpr_budget=float(fpr_budget),
        label=label_for(score, threshold),
        factors=list(factor_provider(model, record)),
        scored_at=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    )
