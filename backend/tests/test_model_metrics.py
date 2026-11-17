"""Checks the PR-AUC, ROC-AUC and confusion counts served by GET /api/model.

The constants come from MODEL_CARD.md; here they are cross-checked against the chart aggregate
``data/score_distribution.json`` so the two sources cannot drift apart.
"""

import json
from pathlib import Path

from fastapi.testclient import TestClient

DATA = Path(__file__).resolve().parents[1] / "data" / "score_distribution.json"


def _budgets(client: TestClient) -> dict[str, dict]:
    """Return the model-card budgets keyed by budget string ('0.05', '0.01')."""
    return {str(b["fpr_budget"]): b for b in client.get("/api/model").json()["budgets"]}


def test_metrics_present_and_exact(client: TestClient) -> None:
    """AUCs and the confusion counts are served with the MODEL_CARD.md values."""
    b = _budgets(client)
    assert b["0.05"]["pr_auc"] == 0.2127 and b["0.05"]["roc_auc"] == 0.9066
    assert b["0.01"]["pr_auc"] == 0.2127
    assert {k: b["0.05"][k] for k in ("tp", "fp", "fn", "tn", "fraud_cases")} == {
        "tp": 359, "fp": 1767, "fn": 343, "tn": 47531, "fraud_cases": 702}
    assert {k: b["0.01"][k] for k in ("tp", "fp", "fn", "tn")} == {"tp": 153, "fp": 305, "fn": 549, "tn": 48993}


def test_counts_match_score_distribution(client: TestClient) -> None:
    """TP, FP, recall and FPR equal the aggregates in score_distribution.json at both thresholds."""
    dist = json.loads(DATA.read_text(encoding="utf-8"))
    for key, card in _budgets(client).items():
        src = dist["thresholds"][key]
        assert card["tp"] == src["tp"] and card["fp"] == src["fp"]
        assert card["fn"] == dist["fraud_rows"] - src["tp"]
        assert card["tn"] == dist["legit_rows"] - src["fp"]
        assert card["fraud_cases"] == dist["fraud_rows"]
        assert round(src["recall"], 4) == card["test_recall"]
        assert round(src["fpr"], 5) == card["test_fpr"]


def test_recall_is_359_over_702(client: TestClient) -> None:
    """Headline recall equals 359/702 to 4 decimal places."""
    card = _budgets(client)["0.05"]
    assert card["test_recall"] == round(359 / 702, 4)
    assert card["tp"] / card["fraud_cases"] == card["test_recall"] or round(card["tp"] / card["fraud_cases"], 4) == card["test_recall"]
