"""Tests for the K03 endpoints, the degraded mode and the global error handlers (FR009, FR010, NFR007)."""

import json
from pathlib import Path

import pytest
from fastapi import APIRouter
from fastapi.testclient import TestClient

import app.services.model_service as model_service
from app.main import create_app

MODEL_DIR = Path(__file__).resolve().parents[1] / "model"
PROTECTED = {"customer_age", "income", "employment_status"}


@pytest.fixture
def degraded_client(monkeypatch: pytest.MonkeyPatch):
    """Client whose model loader fails, so the app starts without a model."""

    def broken(*args, **kwargs):
        raise RuntimeError("C:/secret/path/champion.joblib is corrupt")

    monkeypatch.setattr(model_service, "load_bundle", broken)
    with TestClient(create_app()) as test_client:
        yield test_client


def test_health_ok(client: TestClient) -> None:
    """Health reports the loaded model."""
    body = client.get("/api/health").json()
    assert body == {"status": "ok", "model_loaded": True, "model_version": "feature_policy_v4", "fraudlm_enabled": False, "fraudlm_status": "off"}


def test_model_loaded_once(client: TestClient) -> None:
    """The same LoadedModel object serves every request (no reload per request)."""
    first = client.app.state.model
    client.get("/api/health")
    client.get("/api/model")
    assert first is not None and client.app.state.model is first


def test_model_card_matches_thresholds_json(client: TestClient) -> None:
    """Thresholds in the card equal thresholds.json; headline is a float."""
    card = client.get("/api/model").json()
    source = json.loads((MODEL_DIR / "thresholds.json").read_text(encoding="utf-8"))
    assert card["headline_budget"] == 0.05
    assert card["sha256"] == source["model_sha256"]
    assert [b["threshold"] for b in card["budgets"]] == [source["budgets"][k]["threshold"] for k in ("0.05", "0.01")]
    assert card["budgets"][0]["threshold"] == pytest.approx(0.300830880968)
    assert card["budgets"][1]["threshold"] == pytest.approx(0.567526347484)
    assert card["budgets"][0]["test_recall"] == 0.5114
    assert "7.69%" in card["fairness_note"] and card["limitations"]


def test_schema_matches_file(client: TestClient) -> None:
    """The schema endpoint serves the 26 fields of schema.json and names the protected fields."""
    body = client.get("/api/schema").json()
    source = json.loads((MODEL_DIR / "schema.json").read_text(encoding="utf-8"))
    assert body["field_count"] == 26 == len(body["fields"])
    assert [f["name"] for f in body["fields"]] == [f["name"] for f in source["fields"]]
    assert PROTECTED <= set(body["not_collected"])
    assert not PROTECTED & {f["name"] for f in body["fields"]}
    assert sum(f["nullable"] for f in body["fields"]) == 6


def test_degraded_health(degraded_client: TestClient) -> None:
    """A failed load leaves the app up and health degraded."""
    response = degraded_client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "degraded", "model_loaded": False, "model_version": None, "fraudlm_enabled": False, "fraudlm_status": "off"}


def test_degraded_model_endpoint_503(degraded_client: TestClient) -> None:
    """Model-dependent endpoints return 503 MODEL_UNAVAILABLE without paths or traces."""
    response = degraded_client.get("/api/model")
    assert response.status_code == 503
    assert response.json()["code"] == "MODEL_UNAVAILABLE"
    assert "secret" not in response.text and "joblib" not in response.text


def test_degraded_schema_still_served(degraded_client: TestClient) -> None:
    """The schema does not need the model, so the form can still render."""
    assert degraded_client.get("/api/schema").status_code == 200


def test_404_shape(client: TestClient) -> None:
    """Unknown route gives a {detail, code} 404."""
    response = client.get("/api/nope")
    assert response.status_code == 404
    assert response.json() == {"detail": "Resource not found.", "code": "NOT_FOUND"}


def test_405_shape_keeps_allow_header(client: TestClient) -> None:
    """Wrong method gives a {detail, code} 405 and keeps the Allow header."""
    response = client.post("/api/health")
    assert response.status_code == 405
    assert response.json()["code"] == "METHOD_NOT_ALLOWED"
    assert "GET" in response.headers["allow"]


def test_422_keeps_fastapi_shape() -> None:
    """Validation errors keep {detail:[{loc,msg,type}]}."""
    app = create_app()
    router = APIRouter()

    @router.get("/api/_t/{n}")
    def echo(n: int) -> dict:
        """Test route needing an int."""
        return {"n": n}

    app.include_router(router)
    with TestClient(app) as test_client:
        response = test_client.get("/api/_t/abc")
    assert response.status_code == 422
    assert set(response.json()["detail"][0]) >= {"loc", "msg", "type"}


def test_500_is_generic() -> None:
    """An unexpected error returns a generic body with no trace, path or message."""
    app = create_app()
    router = APIRouter()

    @router.get("/api/_boom")
    def boom() -> dict:
        """Test route that fails."""
        raise ValueError("C:/private/path leaked")

    app.include_router(router)
    with TestClient(app, raise_server_exceptions=False) as test_client:
        response = test_client.get("/api/_boom")
    assert response.status_code == 500
    assert response.json() == {"detail": "An internal error occurred.", "code": "INTERNAL_ERROR"}
    assert "private" not in response.text and "Traceback" not in response.text
