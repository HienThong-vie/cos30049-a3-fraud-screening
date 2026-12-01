"""Tests for the factor explanations (task H11, ``app.services.explain``).

Checks, on the 10 valid H02 reference cases: the SHAP values plus the expected value equal CatBoost's raw
output (log-odds) within 1e-6 and give back the stored score; mapping to the 26 raw fields keeps the total;
every model column is mapped (an unknown one fails loudly); directions follow the sign; no protected
attribute is ever a factor; ``POST /api/predict`` returns the factors; and a predict with factors stays well
inside the NFR001 budget.

Requirement links: FR005 (top non-protected factors), FR009, NFR001 (latency), OOS07 (protected attributes).
"""

from __future__ import annotations

import json
import math
import statistics
import time
from pathlib import Path

import pytest
from catboost import Pool
from fastapi.testclient import TestClient

from app.main import create_app
from app.services import explain as explain_module
from app.services.explain import (
    FEATURE_SOURCES,
    TOP_FACTORS,
    ExplanationError,
    check_mapping,
    explain,
    factors_from,
    field_labels,
    top_factors,
)
from app.services.scoring import complete_application, score_application
from model.bundle import PROTECTED_FIELDS, RAW_FIELDS, catboost_frame, load_bundle

FIXTURES = Path(__file__).resolve().parent / "fixtures"
VALID = json.loads((FIXTURES / "reference_cases.json").read_text(encoding="utf-8"))["valid"]
IDS = [case["id"] for case in VALID]


@pytest.fixture(scope="module")
def model():
    """The champion, loaded once for the module."""
    return load_bundle()


def _raw_output(model, record) -> float:
    """CatBoost's raw (log-odds) output for one record, computed independently of the SHAP call."""
    frame = catboost_frame(model, [record])
    classifier = model.pipeline[-1]
    pool = Pool(frame, cat_features=classifier.get_cat_feature_indices())
    return float(classifier.predict(pool, prediction_type="RawFormulaVal")[0])


@pytest.mark.parametrize("case", VALID, ids=IDS)
def test_contributions_sum_to_raw_output(model, case):
    """Expected value + SHAP values = raw output (1e-6), and its sigmoid is the stored score."""
    record = complete_application(case["application"])
    result = explain(model, record)
    raw = _raw_output(model, record)
    assert abs(result.expected_value + sum(result.by_feature.values()) - raw) < 1e-6
    assert abs(result.raw_output - raw) < 1e-6
    score = 1.0 / (1.0 + math.exp(-raw))
    assert f"{round(score, 12):.12f}" == case["expected"]["score_display"]


@pytest.mark.parametrize("case", VALID, ids=IDS)
def test_field_aggregation_preserves_total(model, case):
    """The 26 per-field contributions add up to the same total as the 44 per-column ones."""
    result = explain(model, complete_application(case["application"]))
    assert len(result.by_feature) == 44
    assert set(result.by_field) == set(RAW_FIELDS)
    assert abs(sum(result.by_field.values()) - sum(result.by_feature.values())) < 1e-9
    assert abs(result.expected_value + sum(result.by_field.values()) - result.raw_output) < 1e-9


@pytest.mark.parametrize("case", VALID, ids=IDS)
def test_factors_shape_order_direction_and_protection(model, case):
    """Top factors: contract keys, schema labels, sign-matched direction, sorted, never protected."""
    factors = top_factors(model, complete_application(case["application"]))
    labels = field_labels()
    assert 0 < len(factors) <= TOP_FACTORS
    for factor in factors:
        assert set(factor) == {"field", "label", "direction", "contribution"}
        assert factor["field"] in RAW_FIELDS
        assert factor["field"] not in PROTECTED_FIELDS
        assert factor["label"] == labels[factor["field"]]
        assert factor["direction"] == ("increases" if factor["contribution"] > 0 else "decreases")
    sizes = [abs(factor["contribution"]) for factor in factors]
    assert sizes == sorted(sizes, reverse=True)


def test_mapping_covers_every_model_column(model):
    """All 44 columns CatBoost receives are mapped, only to the 26 inputs, never to a protected field."""
    columns = list(catboost_frame(model, [complete_application(VALID[0]["application"])]).columns)
    check_mapping(columns)
    sources = {source for name in columns for source in FEATURE_SOURCES[name]}
    assert sources <= set(RAW_FIELDS)
    assert not sources & set(PROTECTED_FIELDS)


def test_unmapped_column_fails_loudly():
    """A model column without a mapping raises instead of being dropped silently."""
    with pytest.raises(ExplanationError, match="new_feature"):
        check_mapping(["velocity_6h", "new_feature"])


def test_shared_features_are_split_equally(model):
    """A two-field feature gives each field half; the missing count goes to the missing fields only."""
    record = complete_application(VALID[0]["application"])
    result = explain(model, record)
    # Recompute payment_type from its two columns: the raw column plus half of payment_device.
    expected = result.by_feature["payment_type"] + result.by_feature["payment_device"] / 2
    assert abs(result.by_field["payment_type"] - expected) < 1e-12
    missing = [name for name in RAW_FIELDS if record[name] is None]
    assert missing, "V01 is expected to have missing fields"
    share = result.by_feature["missing_numeric_count"] / len(missing)
    first = missing[0]
    own = sum(result.by_feature[col] for col, src in FEATURE_SOURCES.items()
              if col in result.by_feature and src == (first,))
    assert abs(result.by_field[first] - (own + share)) < 1e-12


def test_protected_factor_is_refused(model):
    """Defence in depth: a protected attribute in the ranking raises rather than reaching the user."""
    result = explain(model, complete_application(VALID[0]["application"]))
    tampered = type(result)(result.expected_value, result.raw_output, result.by_feature,
                            {**result.by_field, "customer_age": 99.0})
    with pytest.raises(ExplanationError):
        factors_from(tampered)


def test_zero_contribution_fields_are_left_out(model):
    """A field with no contribution has no direction, so it is not listed."""
    result = explain(model, complete_application(VALID[0]["application"]))
    zeroed = type(result)(result.expected_value, result.raw_output, result.by_feature,
                          {name: 0.0 for name in result.by_field})
    assert factors_from(zeroed) == []


def test_score_application_with_provider_keeps_the_score(model):
    """Adding factors does not change the score or label of a reference case."""
    case = VALID[0]
    result = score_application(model, case["application"], 0.05, top_factors)
    assert f"{result.score:.12f}" == case["expected"]["score_display"]
    assert result.factors and result.factors[0]["field"] in RAW_FIELDS


def test_predict_endpoint_returns_factors():
    """``POST /api/predict`` carries the top factors in the contract shape."""
    with TestClient(create_app()) as client:
        body = {"application": VALID[1]["application"], "fpr_budget": 0.05, "record": False}
        response = client.post("/api/predict", json=body)
    assert response.status_code == 200
    factors = response.json()["factors"]
    assert 0 < len(factors) <= TOP_FACTORS
    assert {factor["field"] for factor in factors}.isdisjoint(PROTECTED_FIELDS)
    assert all(factor["direction"] in {"increases", "decreases"} for factor in factors)


def test_predict_with_factors_is_fast(model):
    """Median time of a full score with factors, after a warm-up, is far below the 3 s NFR001 limit."""
    application = VALID[2]["application"]
    score_application(model, application, 0.05, explain_module.top_factors)  # warm-up
    times = []
    for _ in range(20):
        start = time.perf_counter()
        score_application(model, application, 0.05, explain_module.top_factors)
        times.append(time.perf_counter() - start)
    median = statistics.median(times)
    print(f"median predict with factors: {median * 1000:.1f} ms; max {max(times) * 1000:.1f} ms")
    assert median < 0.5


# ------------------------------------------------------------------ batch explanations (H12)


def test_explain_many_equals_explain_per_row(model):
    """explain_many on all ten cases gives each row's single-case values and keeps the per-row sum check."""
    records = [complete_application(case["application"]) for case in VALID]
    batch = explain_module.explain_many(model, records)
    assert len(batch) == len(records)
    for record, result in zip(records, batch):
        single = explain(model, record)
        assert abs(result.expected_value - single.expected_value) < 1e-12
        assert abs(result.raw_output - single.raw_output) < 1e-9
        for name in RAW_FIELDS:
            assert abs(result.by_field[name] - single.by_field[name]) < 1e-9
        assert abs(result.raw_output - _raw_output(model, record)) < 1e-6


def test_explain_many_uses_one_shap_call(model, monkeypatch):
    """The batch builds one Pool, so CatBoost computes the SHAP values in one call; empty input is empty."""
    calls = []
    real_pool = explain_module.Pool

    def counting_pool(*args, **kwargs):
        calls.append(1)
        return real_pool(*args, **kwargs)

    monkeypatch.setattr(explain_module, "Pool", counting_pool)
    explain_module.explain_many(model, [complete_application(case["application"]) for case in VALID])
    assert calls == [1]
    assert explain_module.explain_many(model, []) == []
