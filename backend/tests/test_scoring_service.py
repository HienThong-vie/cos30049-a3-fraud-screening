"""Tests for the scoring service (task K04, ``app.services.scoring``).

The service must reproduce the stored reference scores one case at a time, apply the A2 threshold rule
at both FPR budgets, treat an absent nullable field like ``null``, refuse an absent required field, use
the model loaded once by the app lifespan, and answer quickly after a warm-up.

Requirement links: FR004 (score and label), FR005 (threshold and notice), NFR001 (latency), OOS03
(decision-support labels and notice).
"""

from __future__ import annotations

import json
import statistics
import time
from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.predict import PredictResponse
from app.services import scoring
from app.services.scoring import NOTICE, complete_application, label_for, nullable_fields, score_application
from model.bundle import RAW_FIELDS, load_bundle

FIXTURES = Path(__file__).resolve().parent / "fixtures"
VALID = json.loads((FIXTURES / "reference_cases.json").read_text(encoding="utf-8"))["valid"]
DISPLAY = {0.05: 0.300830880968, 0.01: 0.567526347484}


@pytest.fixture(scope="module")
def model():
    """The champion, loaded once for the module (the app does the same in its lifespan)."""
    return load_bundle()


@pytest.mark.parametrize("case", VALID, ids=[case["id"] for case in VALID])
@pytest.mark.parametrize("budget", [0.05, 0.01])
def test_reference_case_scores_and_labels(model, case, budget):
    """Each valid reference case gives the stored score (12 dp) and label at both budgets."""
    result = score_application(model, case["application"], budget)
    assert f"{result.score:.12f}" == case["expected"]["score_display"]
    assert result.label == case["expected"]["label"][str(budget)]
    assert result.threshold == DISPLAY[budget]
    assert result.fpr_budget == budget
    assert result.factors == []
    assert result.notice == NOTICE
    assert result.model_version == "feature_policy_v4"


def test_result_fits_the_response_schema(model):
    """The result validates as ``PredictResponse`` and carries a UTC ISO timestamp and no input values."""
    result = score_application(model, VALID[0]["application"]).to_dict()
    PredictResponse.model_validate(result)
    assert result["scored_at"].endswith("Z")
    assert datetime.fromisoformat(result["scored_at"]).utcoffset().total_seconds() == 0
    assert set(result).isdisjoint(RAW_FIELDS)
    assert result["id"].startswith("p_")


def test_absent_nullable_fields_equal_null(model):
    """Leaving out the six nullable fields scores the same as sending them as ``null``."""
    nullable = nullable_fields()
    assert len(nullable) == 6
    with_nulls = dict(VALID[0]["application"], **{name: None for name in nullable})
    absent = {k: v for k, v in with_nulls.items() if k not in nullable}
    assert score_application(model, absent).score == score_application(model, with_nulls).score


def test_absent_required_field_is_refused():
    """An absent required field raises ``ValueError`` naming it instead of scoring as missing."""
    application = {k: v for k, v in VALID[0]["application"].items() if k != "velocity_6h"}
    with pytest.raises(ValueError, match="velocity_6h"):
        complete_application(application)


def test_extra_keys_never_reach_the_model():
    """Keys outside the 26 inputs (e.g. a protected attribute) are dropped before scoring (OOS07)."""
    record = complete_application(dict(VALID[0]["application"], income=0.9))
    assert list(record) == list(RAW_FIELDS)


def test_unsupported_budget_is_refused(model):
    """Only the calibrated 0.05 and 0.01 budgets are served."""
    with pytest.raises(ValueError):
        score_application(model, VALID[0]["application"], 0.1)


def test_threshold_rule_is_inclusive_and_full_precision(model):
    """``score >= threshold`` uses the full-precision threshold, not the rounded display value."""
    full = model.threshold(0.05)
    assert label_for(full, full) == "Needs review"
    assert label_for(0.300830880968, full) == "Below review threshold"  # display value is just below


def test_factor_hook_is_called_with_the_full_record(model):
    """A factor provider (H11) receives the loaded model and the completed 26-field record."""
    seen = {}

    def provider(loaded, record):
        seen["model"], seen["fields"] = loaded, list(record)
        return [{"field": "velocity_6h", "label": "x", "direction": "increases", "contribution": 0.1}]

    result = score_application(model, VALID[0]["application"], factor_provider=provider)
    assert seen == {"model": model, "fields": list(RAW_FIELDS)}
    assert result.factors[0]["field"] == "velocity_6h"


def test_service_uses_the_model_loaded_by_the_lifespan(monkeypatch):
    """Scoring through ``app.state.model`` never loads the bundle again."""
    with TestClient(create_app()) as client:
        loaded = client.app.state.model
        assert loaded is not None

        def fail(*args, **kwargs):
            raise AssertionError("model reloaded during scoring")

        monkeypatch.setattr("model.bundle.load_bundle", fail)
        monkeypatch.setattr("app.services.model_service.load_bundle", fail)
        assert score_application(loaded, VALID[1]["application"]).score >= 0


def test_one_call_latency_after_warm_up(model):
    """NFR001 evidence: after a warm-up, 20 single-case calls each finish well under 3 s."""
    application = VALID[0]["application"]
    score_application(model, application)  # warm-up
    times = []
    for _ in range(20):
        start = time.perf_counter()
        score_application(model, application)
        times.append(time.perf_counter() - start)
    times.sort()
    median, p95 = statistics.median(times), times[18]
    print(f"\nscoring latency over 20 calls: median {median * 1000:.1f} ms, p95 {p95 * 1000:.1f} ms")
    assert max(times) < 3.0
    assert p95 < 0.5


def test_module_does_not_load_a_model():
    """The service module keeps no model of its own (it is handed ``app.state.model``)."""
    assert not any(type(v).__name__ == "LoadedModel" for v in vars(scoring).values())
