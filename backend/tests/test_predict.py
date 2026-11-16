"""Tests for ``POST /api/predict``: scoring, strict validation, error handlers, privacy and timing.

Requirements covered: FR001-FR005 (submit, validate, score, label, threshold, factors), FR009, FR010 and
NFR007 (safe error bodies), NFR001 (20 timed requests) and NFR004 (no values kept, logged or echoed).
The H02 reference cases (``tests/fixtures/reference_cases.json``) drive the valid and invalid checks.
"""

from __future__ import annotations

import copy
import json
import logging
import time
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.routers import predict as predict_router
from app.schemas.application import PROTECTED_FIELDS
from app.services.history import HISTORY_FIELDS
from app.services.scoring import NOTICE
from model.validation import load_fields, validate_request

CASES = json.loads((Path(__file__).resolve().parent / "fixtures" / "reference_cases.json").read_text("utf-8"))
VALID = CASES["valid"]
INVALID = CASES["invalid"]
RESPONSE_KEYS = {"id", "score", "threshold", "fpr_budget", "label", "factors", "model_version", "scored_at", "notice"}
THRESHOLDS = {0.05: 0.300830880968, 0.01: 0.567526347484}


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    """One app for the module, so the model is loaded once (as in production).

    Yields:
        A ``TestClient`` with the lifespan run.
    """
    with TestClient(create_app()) as test_client:
        yield test_client


def _body(case: dict | None = None, **changes) -> dict:
    """Return a fresh request body from a valid case with application fields changed.

    Args:
        case: Valid reference case to start from; defaults to V01.
        **changes: Application fields to set.

    Returns:
        A deep-copied body ``{application, fpr_budget}``.
    """
    case = case or VALID[0]
    application = copy.deepcopy(case["application"])
    application.update(changes)
    return {"application": application, "fpr_budget": case["fpr_budget"]}


def _issues(response) -> list[tuple[list, str]]:
    """List the ``(loc, type)`` pairs of a 422 response.

    Args:
        response: The HTTP response.

    Returns:
        One pair per error.
    """
    assert response.status_code == 422, response.text
    return [(issue["loc"], issue["type"]) for issue in response.json()["detail"]]


# --- Valid cases -------------------------------------------------------------------------------


@pytest.mark.parametrize("case", VALID, ids=[case["id"] for case in VALID])
def test_valid_case_scores_as_expected(client: TestClient, case: dict) -> None:
    """V01-V10 return the expected score, threshold and label at the case's budget (FR003-FR005)."""
    response = client.post("/api/predict", json=_body(case))
    assert response.status_code == 200, response.text
    data = response.json()
    assert set(data) == RESPONSE_KEYS
    assert data["score"] == case["expected"]["score"]
    assert data["label"] == case["expected"]["label_at_fpr_budget"]
    assert data["threshold"] == THRESHOLDS[case["fpr_budget"]]
    assert data["fpr_budget"] == case["fpr_budget"]
    assert data["model_version"] == "feature_policy_v4"
    assert data["notice"] == NOTICE
    assert data["id"].startswith("p_") and data["scored_at"].endswith("Z")
    assert isinstance(data["factors"], list)


@pytest.mark.parametrize("budget", [0.05, 0.01])
def test_both_budgets_give_the_expected_labels(client: TestClient, budget: float) -> None:
    """Every valid case gets the H02 label at both budgets; switching budget does not change the score."""
    for case in VALID:
        body = _body(case)
        body["fpr_budget"] = budget
        data = client.post("/api/predict", json=body).json()
        assert data["label"] == case["expected"]["label"][str(budget)], case["id"]
        assert data["score"] == case["expected"]["score"], case["id"]


def test_budget_defaults_to_five_percent(client: TestClient) -> None:
    """An omitted ``fpr_budget`` means the 5% headline budget."""
    body = _body()
    del body["fpr_budget"]
    data = client.post("/api/predict", json=body).json()
    assert data["fpr_budget"] == 0.05 and data["threshold"] == THRESHOLDS[0.05]


def test_nullable_fields_may_be_null_or_omitted(client: TestClient) -> None:
    """The six nullable fields accept ``null`` and may be left out; both score the same."""
    nullable = [name for name, spec in load_fields().items() if spec["nullable"]]
    assert len(nullable) == 6
    with_nulls = _body(**{name: None for name in nullable})
    omitted = copy.deepcopy(with_nulls)
    for name in nullable:
        del omitted["application"][name]
    first = client.post("/api/predict", json=with_nulls)
    second = client.post("/api/predict", json=omitted)
    assert first.status_code == second.status_code == 200
    assert first.json()["score"] == second.json()["score"]


def test_whole_number_floats_are_accepted_for_int_fields(client: TestClient) -> None:
    """``48.0`` is a valid whole number for an int field (A2 examples send floats)."""
    assert client.post("/api/predict", json=_body(current_address_months_count=48.0)).status_code == 200


# --- Invalid cases -----------------------------------------------------------------------------


@pytest.mark.parametrize("case", INVALID, ids=[case["id"] for case in INVALID])
def test_invalid_case_is_rejected_at_the_expected_place(client: TestClient, case: dict) -> None:
    """I01-I10 give exactly the H02 loc and type, a readable message and only {loc, msg, type}."""
    if case["send_body"]:
        response = client.post("/api/predict", json=case["body"])
    else:
        response = client.post("/api/predict")
    assert _issues(response) == [(e["loc"], e["type"]) for e in case["expected_errors"]]
    for issue in response.json()["detail"]:
        assert set(issue) == {"loc", "msg", "type"}
        assert issue["msg"] and "Field required" not in issue["msg"]
        assert "Extra inputs" not in issue["msg"] and "Input should" not in issue["msg"]
        name = issue["loc"][-1]
        # Field-level messages use the schema label, so the form can show them as they are.
        if len(issue["loc"]) == 3 and name in load_fields():
            assert load_fields()[name]["label"] in issue["msg"]
    # One rule set: the API gives the same errors, word for word, as the H02 validation helper.
    assert response.json()["detail"] == validate_request(case["body"] if case["send_body"] else None)


def test_range_message_names_the_allowed_values(client: TestClient) -> None:
    """An out-of-range number says which range is allowed."""
    response = client.post("/api/predict", json=_body(velocity_6h=99999))
    detail = response.json()["detail"]
    assert _issues(response) == [(["body", "application", "velocity_6h"], "less_than_equal")]
    assert detail[0]["msg"] == "Application velocity (6 hours) must be a number between -171 and 16716"


@pytest.mark.parametrize("field", PROTECTED_FIELDS)
def test_protected_field_is_refused_without_being_a_reason(client: TestClient, field: str) -> None:
    """customer_age, income and employment_status are refused by name, as non-inputs (OOS07)."""
    response = client.post("/api/predict", json=_body(**{field: 30}))
    assert _issues(response) == [(["body", "application", field], "extra_forbidden")]
    msg = response.json()["detail"][0]["msg"]
    assert "protected attribute" in msg and "not a model input" in msg
    assert "score" not in msg.lower() and "review" not in msg.lower()


@pytest.mark.parametrize(
    "changes,loc_tail,kind",
    [
        ({"velocity_6h": True}, "velocity_6h", "float_type"),  # booleans are not numbers
        ({"credit_risk_score": False}, "credit_risk_score", "int_type"),
        ({"days_since_request": "0.02"}, "days_since_request", "float_type"),  # no numeric text
        ({"current_address_months_count": 48.5}, "current_address_months_count", "int_from_float"),
        ({"payment_type": "ab"}, "payment_type", "literal_error"),
        ({"payment_type": None}, "payment_type", "literal_error"),
        ({"foreign_request": 2}, "foreign_request", "literal_error"),
        ({"foreign_request": "1"}, "foreign_request", "literal_error"),
        ({"zip_count_4w": 0}, "zip_count_4w", "greater_than_equal"),
        ({"velocity_6h": 10**400}, "velocity_6h", "float_type"),  # too large for a float: 422, not 500
        ({"zip_count_4w": 10**400}, "zip_count_4w", "int_type"),
    ],
)
def test_strict_field_rules(client: TestClient, changes: dict, loc_tail: str, kind: str) -> None:
    """No coercion of booleans or text, whole numbers only for ints, exact codes, ranges enforced."""
    response = client.post("/api/predict", json=_body(**changes))
    assert _issues(response) == [(["body", "application", loc_tail], kind)]


@pytest.mark.parametrize(
    "extra,loc,kind",
    [
        ({"fpr_budget": "0.05"}, ["body", "fpr_budget"], "literal_error"),
        ({"fpr_budget": True}, ["body", "fpr_budget"], "literal_error"),
        ({"fpr_budget": 10**400}, ["body", "fpr_budget"], "literal_error"),
        ({"record": "false"}, ["body", "record"], "bool_type"),
        ({"record": 0}, ["body", "record"], "bool_type"),
        ({"debug": 1}, ["body", "debug"], "extra_forbidden"),
        ({"application": "not an object"}, ["body", "application"], "model_attributes_type"),
    ],
)
def test_request_level_rules(client: TestClient, extra: dict, loc: list, kind: str) -> None:
    """Budget, record flag, unknown top-level keys and a non-object application are rejected."""
    body = _body()
    body.update(extra)
    response = client.post("/api/predict", json=body)
    assert _issues(response) == [(loc, kind)]
    assert response.json()["detail"] == validate_request(body)


def test_malformed_json_and_non_object_body(client: TestClient) -> None:
    """Broken JSON and a JSON list both give a 422 with a plain message, not a 500."""
    broken = client.post("/api/predict", content=b"{not json", headers={"Content-Type": "application/json"})
    assert broken.status_code == 422 and broken.json()["detail"][0]["msg"] == "Request body is not valid JSON"
    listed = client.post("/api/predict", json=[1, 2])
    assert listed.status_code == 422 and listed.json()["detail"][0]["loc"] == ["body"]


# --- Error handlers ----------------------------------------------------------------------------


def test_model_unavailable_gives_503() -> None:
    """Without a loaded model the route answers 503 MODEL_UNAVAILABLE with safe text."""
    with TestClient(create_app()) as fresh:
        fresh.app.state.model = None
        response = fresh.post("/api/predict", json=_body())
    assert response.status_code == 503
    assert response.json()["code"] == "MODEL_UNAVAILABLE"


def test_unexpected_error_gives_generic_500(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """A failure inside scoring returns the generic 500 body with no message, trace or path."""

    def explode(*args, **kwargs):
        """Stand-in scorer that fails with a revealing message."""
        raise RuntimeError("D:/secret/path velocity_6h=5200")

    monkeypatch.setattr(predict_router, "score_application", explode)
    with TestClient(client.app, raise_server_exceptions=False) as failing:
        response = failing.post("/api/predict", json=_body())
    assert response.status_code == 500
    assert response.json() == {"detail": "An internal error occurred.", "code": "INTERNAL_ERROR"}
    assert "secret" not in response.text and "Traceback" not in response.text


# --- Privacy (NFR004, D1) ----------------------------------------------------------------------


def test_history_hook_gets_only_the_summary(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """A recorded call hands exactly the D1 summary fields to the history; record=false hands nothing."""
    stored: list[dict] = []
    monkeypatch.setattr(predict_router, "record_prediction", stored.append)
    body = _body()
    data = client.post("/api/predict", json=body).json()
    assert len(stored) == 1 and tuple(stored[0]) == HISTORY_FIELDS
    assert stored[0]["id"] == data["id"] and stored[0]["score"] == data["score"]
    # No application value or field name reaches the history entry.
    text = json.dumps(stored[0])
    assert not any(name in text for name in body["application"] if name not in {f["field"] for f in data["factors"]})

    body["record"] = False
    assert client.post("/api/predict", json=body).status_code == 200
    assert len(stored) == 1


def test_responses_and_logs_never_hold_application_values(client: TestClient) -> None:
    """Neither a 200, a 422 nor the request log contains a distinctive submitted value."""
    records: list[str] = []
    handler = logging.Handler()
    handler.emit = lambda record: records.append(record.getMessage())  # type: ignore[method-assign]
    logger = logging.getLogger("fraud_api")
    logger.addHandler(handler)
    try:
        ok = client.post("/api/predict", json=_body(velocity_6h=4321.987654))
        bad = client.post("/api/predict", json=_body(velocity_6h=98765.4321))
    finally:
        logger.removeHandler(handler)
    assert ok.status_code == 200 and bad.status_code == 422
    assert "4321.987654" not in ok.text and "98765.4321" not in bad.text
    assert not any("4321.987654" in line or "98765.4321" in line for line in records)
    assert any("POST /api/predict 200" in line for line in records)


def test_openapi_documents_the_route(client: TestClient) -> None:
    """``/docs`` shows the route with its tag, summary, request model and error responses."""
    spec = client.get("/openapi.json").json()
    operation = spec["paths"]["/api/predict"]["post"]
    assert operation["tags"] == ["predict"] and operation["summary"] == "Score one application"
    assert {"200", "422", "503", "500"} <= set(operation["responses"])
    application = spec["components"]["schemas"]["Application"]
    assert application["additionalProperties"] is False and len(application["properties"]) == 26


# --- Timing (NFR001) ---------------------------------------------------------------------------


def test_twenty_requests_under_three_seconds(client: TestClient) -> None:
    """After one warm-up call, at least 19 of 20 predict requests finish in under 3 s."""
    client.post("/api/predict", json=_body())
    durations = []
    for index in range(20):
        start = time.perf_counter()
        response = client.post("/api/predict", json=_body(VALID[index % len(VALID)]))
        durations.append(time.perf_counter() - start)
        assert response.status_code == 200
    assert sum(duration < 3.0 for duration in durations) >= 19
