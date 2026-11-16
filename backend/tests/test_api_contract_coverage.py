"""Contract coverage tests: every documented endpoint, status code and response shape (FR009, FR010, NFR007).

Fills the gaps left by the per-endpoint modules: each success body is validated against its Pydantic
response model (the models the OpenAPI document is built from), wrong methods return 405 on every
path, CORS covers preflight, and no response anywhere (any status) carries a stack trace or file path.
Chat (``POST /api/chat``) is planned and not built yet, so it is not tested here.
"""

from __future__ import annotations

import copy
import json
import re
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import app.services.history as history_service
import app.services.stats_service as stats_service
from app.main import create_app
from app.routers import predict as predict_router
from app.schemas.errors import ErrorResponse, ValidationErrorResponse
from app.schemas.health import HealthResponse
from app.schemas.model_info import ModelCard, SchemaResponse
from app.schemas.predict import PredictionList, PredictResponse
from app.schemas.stats import CategoryStats, MonthlyStats, ScoreDistributionStats

CASES = json.loads((Path(__file__).resolve().parent / "fixtures" / "reference_cases.json").read_text("utf-8"))
VALID = CASES["valid"][0]
ORIGIN = "http://localhost:5173"
# Patterns that would reveal internals: Python traces, drive or POSIX paths, source and model file names.
LEAK = re.compile(r"Traceback|File \"|\.py\b|[A-Za-z]:[\\/]|/usr/|/home/|site-packages|\.joblib", re.I)


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    """One app for the module so the model loads once.

    Yields:
        A ``TestClient`` with the lifespan run.
    """
    with TestClient(create_app()) as test_client:
        yield test_client


def _body(**changes) -> dict:
    """Return a valid predict body with application fields changed.

    Args:
        **changes: Application fields to set.

    Returns:
        A fresh request body.
    """
    application = copy.deepcopy(VALID["application"])
    application.update(changes)
    return {"application": application, "fpr_budget": VALID["fpr_budget"]}


def _assert_error(response, status: int, code: str) -> None:
    """Check a ``{detail, code}`` error body against the ErrorResponse model.

    Args:
        response: The HTTP response.
        status: Expected status code.
        code: Expected ``code`` value.
    """
    assert response.status_code == status
    ErrorResponse.model_validate(response.json())
    assert response.json()["code"] == code
    assert set(response.json()) == {"detail", "code"}


# --- Success paths match the response models ----------------------------------------------------


def test_health_body_matches_model(client: TestClient) -> None:
    """GET /api/health returns exactly the HealthResponse fields."""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert set(response.json()) == set(HealthResponse.model_fields)
    HealthResponse.model_validate(response.json())


def test_model_card_body_matches_model(client: TestClient) -> None:
    """GET /api/model returns exactly the ModelCard fields."""
    response = client.get("/api/model")
    assert response.status_code == 200
    ModelCard.model_validate(response.json())
    assert set(response.json()) == set(ModelCard.model_fields)


def test_schema_body_matches_model(client: TestClient) -> None:
    """GET /api/schema returns SchemaResponse with 26 fields and no protected field."""
    response = client.get("/api/schema")
    assert response.status_code == 200
    body = SchemaResponse.model_validate(response.json())
    assert len(body.fields) == 26
    assert {"customer_age", "income", "employment_status"}.isdisjoint(f.name for f in body.fields)


def test_predict_body_matches_model(client: TestClient) -> None:
    """POST /api/predict returns exactly the PredictResponse fields with a score in 0 to 1."""
    response = client.post("/api/predict", json=_body())
    assert response.status_code == 200
    assert set(response.json()) == set(PredictResponse.model_fields)
    body = PredictResponse.model_validate(response.json())
    assert 0 <= body.score <= 1
    assert body.label in {"Needs review", "Below review threshold"}


@pytest.mark.parametrize(
    ("path", "model"),
    [
        ("/api/stats/monthly", MonthlyStats),
        ("/api/stats/category", CategoryStats),
        ("/api/stats/category?feature=payment_type&months=0-5", CategoryStats),
        ("/api/stats/score_distribution", ScoreDistributionStats),
    ],
)
def test_stats_bodies_match_models(client: TestClient, path: str, model) -> None:
    """Each chart endpoint returns a body valid for its own response model."""
    response = client.get(path)
    assert response.status_code == 200
    model.model_validate(response.json())


def test_predictions_list_body_matches_model(client: TestClient) -> None:
    """GET /api/predictions returns PredictionList with one item after one recorded prediction."""
    client.post("/api/predict", json=_body())
    response = client.get("/api/predictions")
    assert response.status_code == 200
    body = PredictionList.model_validate(response.json())
    assert body.count == len(body.items) == 1


def test_delete_returns_204_with_empty_body(client: TestClient) -> None:
    """DELETE /api/predictions/{id} answers 204 with no body, and the item is gone afterwards."""
    item_id = client.post("/api/predict", json=_body()).json()["id"]
    response = client.delete(f"/api/predictions/{item_id}")
    assert response.status_code == 204
    assert response.content == b""
    assert client.get("/api/predictions").json()["count"] == 0


# --- Documented error codes on every path -------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("post", "/api/health"),
        ("put", "/api/model"),
        ("delete", "/api/schema"),
        ("get", "/api/predict"),
        ("post", "/api/stats/monthly"),
        ("post", "/api/predictions"),
        ("get", "/api/predictions/some-id"),
    ],
)
def test_wrong_method_is_405(client: TestClient, method: str, path: str) -> None:
    """Every documented path answers 405 METHOD_NOT_ALLOWED for an unsupported method."""
    _assert_error(getattr(client, method)(path), 405, "METHOD_NOT_ALLOWED")


def test_unknown_history_id_is_404(client: TestClient) -> None:
    """DELETE of an unknown id gives 404 NOT_FOUND with the documented text."""
    response = client.delete("/api/predictions/does-not-exist")
    _assert_error(response, 404, "NOT_FOUND")
    assert response.json()["detail"] == "Prediction not found."


def test_unknown_chart_is_404(client: TestClient) -> None:
    """An unknown chart name is a 404 and the message lists the valid names."""
    response = client.get("/api/stats/pie")
    _assert_error(response, 404, "NOT_FOUND")
    assert "monthly" in response.json()["detail"]


@pytest.mark.parametrize("limit", ["0", "201", "abc", "-1"])
def test_predictions_bad_limit_is_422(client: TestClient, limit: str) -> None:
    """A limit outside 1 to 200, or not a number, gives a 422 in FastAPI's shape."""
    response = client.get(f"/api/predictions?limit={limit}")
    assert response.status_code == 422
    ValidationErrorResponse.model_validate(response.json())


@pytest.mark.parametrize(
    ("field", "value", "kind"),
    [
        ("velocity_6h", "high", "float_type"),
        ("velocity_6h", 999999, "less_than_equal"),
        ("zip_count_4w", "x", "int_type"),
        ("zip_count_4w", 1.5, "int_from_float"),
        ("housing_status", "ZZ", "literal_error"),
        ("email_is_free", True, "literal_error"),
        ("income", 5000, "extra_forbidden"),
        ("customer_age", 30, "extra_forbidden"),
        ("employment_status", "CA", "extra_forbidden"),
    ],
)
def test_predict_422_per_field_type(client: TestClient, field: str, value, kind: str) -> None:
    """Each field type fails with its documented 422 type and the field in ``loc``."""
    response = client.post("/api/predict", json=_body(**{field: value}))
    assert response.status_code == 422
    ValidationErrorResponse.model_validate(response.json())
    issue = response.json()["detail"][0]
    assert issue["type"] == kind
    assert field in issue["loc"]


def test_predict_503_when_model_missing() -> None:
    """With no model loaded, predict answers 503 MODEL_UNAVAILABLE in the shared error shape."""
    with TestClient(create_app()) as fresh:
        fresh.app.state.model = None
        _assert_error(fresh.post("/api/predict", json=_body()), 503, "MODEL_UNAVAILABLE")


def test_model_endpoint_503_when_model_missing() -> None:
    """GET /api/model answers 503 MODEL_UNAVAILABLE when the model is not loaded."""
    with TestClient(create_app()) as fresh:
        fresh.app.state.model = None
        _assert_error(fresh.get("/api/model"), 503, "MODEL_UNAVAILABLE")


def _explode(*args, **kwargs):
    """Stand-in for a service call that fails with a message holding a path and a value."""
    raise RuntimeError("D:/secret/dir/file.py leaked 5200")


@pytest.mark.parametrize(
    ("method", "path", "target"),
    [
        ("get", "/api/predictions", (history_service.store, "list")),
        ("delete", "/api/predictions/abc", (history_service.store, "delete")),
        ("get", "/api/stats/monthly", (stats_service, "get_monthly")),
    ],
)
def test_unexpected_failure_is_500_with_safe_body(client: TestClient, monkeypatch, method: str, path: str, target) -> None:
    """A failure inside a documented GET or DELETE handler becomes INTERNAL_ERROR without internals."""
    monkeypatch.setattr(target[0], target[1], _explode)
    with TestClient(client.app, raise_server_exceptions=False) as failing:
        response = getattr(failing, method)(path)
    _assert_error(response, 500, "INTERNAL_ERROR")
    assert "secret" not in response.text and "5200" not in response.text


# --- CORS ---------------------------------------------------------------------------------------


def test_cors_preflight_for_predict(client: TestClient) -> None:
    """A preflight from the configured origin is allowed for POST with a JSON content type."""
    response = client.options(
        "/api/predict",
        headers={"Origin": ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert "POST" in response.headers["access-control-allow-methods"]


def test_cors_blocks_other_origin(client: TestClient) -> None:
    """A preflight from an unlisted origin gets no allow-origin header, and no wildcard is ever sent."""
    response = client.options(
        "/api/predict",
        headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in response.headers
    assert client.get("/api/health", headers={"Origin": ORIGIN}).headers["access-control-allow-origin"] != "*"


# --- No stack trace or file path in any response ------------------------------------------------


def test_no_error_response_leaks_a_trace_or_path(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Across 404, 405, 422, 503 and 500 responses no body holds a stack trace, file path or source file name."""
    responses = [
        client.get("/api/nope"),
        client.get("/api/stats/pie"),
        client.get("/api/stats/monthly?months=9-1"),
        client.get("/api/stats/category?feature=income"),
        client.get("/api/predictions?limit=0"),
        client.delete("/api/predictions/missing"),
        client.post("/api/health"),
        client.post("/api/predict"),
        client.post("/api/predict", content=b"{not json", headers={"Content-Type": "application/json"}),
        client.post("/api/predict", json=_body(velocity_6h="x")),
        client.post("/api/predict", json=_body(income=1)),
        client.post("/api/predict", json={**_body(), "fpr_budget": 0.5}),
    ]
    with TestClient(create_app()) as unloaded:
        unloaded.app.state.model = None
        responses += [unloaded.post("/api/predict", json=_body()), unloaded.get("/api/model")]

    def explode(*args, **kwargs):
        """Stand-in scorer that fails with a revealing message."""
        raise RuntimeError("C:\\Users\\x\\app\\scoring.py line 12 Traceback value=5200")

    monkeypatch.setattr(predict_router, "score_application", explode)
    with TestClient(client.app, raise_server_exceptions=False) as failing:
        responses.append(failing.post("/api/predict", json=_body()))

    assert {404, 405, 422, 500, 503} <= {r.status_code for r in responses}
    for response in responses:
        assert response.status_code >= 400
        assert not LEAK.search(response.text), (response.status_code, response.text[:200])
