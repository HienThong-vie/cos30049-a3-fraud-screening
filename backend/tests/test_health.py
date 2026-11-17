"""Smoke tests for the application factory and the health endpoint."""

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health_returns_ok(client: TestClient) -> None:
    """GET /api/health answers 200 with the documented keys."""
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok" and body["model_loaded"] is True
    assert set(body) == {"status", "model_loaded", "model_version", "fraudlm_enabled", "fraudlm_status"}
    assert body["fraudlm_enabled"] is False
    assert body["fraudlm_status"] == "off"


def test_unknown_path_returns_404(client: TestClient) -> None:
    """An unknown path returns 404 rather than a server error."""
    assert client.get("/api/does-not-exist").status_code == 404


def test_cors_allows_configured_origin_only() -> None:
    """A preflight from the configured origin is allowed; any other origin is not."""
    app = create_app(Settings(cors_origins="http://localhost:5173"))
    with TestClient(app) as test_client:
        allowed = test_client.options(
            "/api/health",
            headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
        )
        blocked = test_client.options(
            "/api/health",
            headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "GET"},
        )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert "access-control-allow-origin" not in blocked.headers
