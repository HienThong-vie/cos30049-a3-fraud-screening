"""Builds the ``GET /api/model`` card and the ``GET /api/schema`` body from the packaged files.

Thresholds come from ``model/thresholds.json`` and the schema from ``model/schema.json``. The test
metrics, fairness note and limitations are the A2 figures copied into ``model/MODEL_CARD.md``; the
constants below cite the section they come from so no number is invented here.
"""

import json
from functools import lru_cache
from pathlib import Path

from app.schemas.model_info import BudgetInfo, ModelCard, SchemaResponse

MODEL_DIR = Path(__file__).resolve().parents[2] / "model"

MODEL_NAME = "CatBoost champion"
EXPERIMENT = "feature_policy_v4"

# MODEL_CARD.md section 6 (A2 report.json test_policies), test months 6-7, exploratory.
# Rounded the same way as in docs/api-contract.md.
TEST_METRICS = {
    "0.05": {"test_recall": 0.5114, "test_fpr": 0.03584, "test_precision": 0.1689},
    "0.01": {"test_recall": 0.2179, "test_fpr": 0.00619, "test_precision": 0.3341},
}

# MODEL_CARD.md section 6 (same A2 report.json rows): budget-independent AUCs and the confusion counts.
# AUCs are rounded to 4 dp like the metrics above (report.json: pr_auc 0.21266755368540877,
# roc_auc 0.9065731011550314). Counts are exact. TN = 49,298 legitimate rows - FP.
FRAUD_CASES = 702
PR_AUC = round(0.21266755368540877, 4)
ROC_AUC = round(0.9065731011550314, 4)
CONFUSION_COUNTS = {
    "0.05": {"tp": 359, "fp": 1767, "fn": 343, "tn": 47531},
    "0.01": {"tp": 153, "fp": 305, "fn": 549, "tn": 48993},
}

# MODEL_CARD.md section 7 (A2 fairness_age.json).
FAIRNESS_NOTE = (
    "At the 5% budget the test false-positive rate is 7.69% for age 50 and over against 2.78% under 50 "
    "(ratio 2.76). Age is not a model input."
)

# MODEL_CARD.md section 8.
LIMITATIONS = [
    "Synthetic BAF data only.",
    "Test months 6-7 are exploratory: they were inspected during development.",
    "The score ranks cases; it is not a probability.",
    "The false-positive rate is higher for older applicants.",
    "Values outside the training ranges are rejected, not extrapolated.",
]


@lru_cache
def _read_json(name: str) -> dict:
    """Read and cache one JSON file from the model folder.

    Args:
        name: File name inside ``model/``.

    Returns:
        The parsed JSON object.
    """
    return json.loads((MODEL_DIR / name).read_text(encoding="utf-8"))


def read_thresholds() -> dict:
    """Return the parsed thresholds.json (cached; callers must not change it).

    Returns:
        The thresholds document, including the review rule and calibration text.
    """
    return _read_json("thresholds.json")


def budget_thresholds() -> dict[float, float]:
    """Map each served budget to its full-precision review threshold from thresholds.json.

    Returns:
        ``{0.05: 0.3008..., 0.01: 0.5675...}``.
    """
    return {entry["fpr_budget"]: entry["threshold"] for entry in read_thresholds()["budgets"].values()}


def build_model_card() -> ModelCard:
    """Assemble the model card from thresholds.json and the cited constants.

    Returns:
        A ``ModelCard`` with one ``BudgetInfo`` per budget, headline first.
    """
    thresholds = _read_json("thresholds.json")
    budgets = [
        BudgetInfo(
            label=entry["label"],
            fpr_budget=entry["fpr_budget"],
            threshold=entry["threshold"],
            pr_auc=PR_AUC,
            roc_auc=ROC_AUC,
            fraud_cases=FRAUD_CASES,
            **CONFUSION_COUNTS[key],
            **TEST_METRICS[key],
        )
        for key, entry in thresholds["budgets"].items()
    ]
    return ModelCard(
        name=MODEL_NAME,
        experiment=EXPERIMENT,
        sha256=thresholds["model_sha256"],
        headline_budget=float(thresholds["headline_budget"]),
        budgets=budgets,
        fairness_note=FAIRNESS_NOTE,
        limitations=LIMITATIONS,
    )


def build_schema() -> SchemaResponse:
    """Build the field-rule response from schema.json.

    Returns:
        A ``SchemaResponse``; ``not_collected`` is the list of rejected field names.
    """
    raw = _read_json("schema.json")
    return SchemaResponse(
        schema_version=raw["schema_version"],
        field_count=raw["field_count"],
        sections=raw["sections"],
        fields=raw["fields"],
        not_collected=raw["not_collected"]["fields"],
    )
