"""Tests for the in-memory prediction history (task H04b).

Requirements covered: FR009 (documented GET/DELETE endpoints), NFR004 and C10 (no application values
stored, nothing written to disk), decision D1 (summary fields only, cleared on restart).
"""

from __future__ import annotations

import copy
import json
import threading
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services import history
from app.services.history import HISTORY_FIELDS, HistoryStore, make_summary

CASES = json.loads((Path(__file__).resolve().parent / "fixtures" / "reference_cases.json").read_text("utf-8"))
BASE = CASES["valid"][0]
BACKEND = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    """One app for the module so the model loads once.

    Yields:
        A ``TestClient`` with the lifespan run.
    """
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def empty_history() -> None:
    """Start every test with an empty history."""
    history.store.clear()


def _body(record: bool | None = None, **changes) -> dict:
    """Build a valid predict body, optionally with ``record`` and changed application fields.

    Args:
        record: Value for ``record``; omitted from the body when None.
        **changes: Application fields to override.

    Returns:
        A fresh request body.
    """
    application = copy.deepcopy(BASE["application"])
    application.update(changes)
    body = {"application": application, "fpr_budget": BASE["fpr_budget"]}
    if record is not None:
        body["record"] = record
    return body


def _summary(index: int) -> dict:
    """Build a synthetic summary with a distinct id.

    Args:
        index: Number used in the id.

    Returns:
        A dict with the ``HISTORY_FIELDS`` keys.
    """
    factor = {"field": "velocity_6h", "label": "x", "direction": "increases", "contribution": 0.1}
    return {"id": f"p_{index:04d}", "scored_at": "2026-11-18T09:30:00Z", "score": 0.5, "threshold": 0.3,
            "fpr_budget": 0.05, "label": "Needs review", "factors": [factor]}


def _files() -> set[Path]:
    """List the backend files that are not environment or cache folders.

    Returns:
        The set of file paths.
    """
    skip = {".venv", "__pycache__", ".pytest_cache"}
    return {p for p in BACKEND.rglob("*") if p.is_file() and not skip & set(p.relative_to(BACKEND).parts)}


def test_empty_history(client: TestClient) -> None:
    """An empty history is a valid 200 result."""
    response = client.get("/api/predictions")
    assert response.status_code == 200 and response.json() == {"items": [], "count": 0}


def test_record_flag_controls_storage_and_order(client: TestClient) -> None:
    """``record: true`` and an omitted ``record`` add entries, ``record: false`` adds none; newest first."""
    client.post("/api/predict", json=_body(record=False))
    assert client.get("/api/predictions").json()["count"] == 0
    first = client.post("/api/predict", json=_body(record=True)).json()
    second = client.post("/api/predict", json=_body()).json()
    data = client.get("/api/predictions").json()
    assert data["count"] == 2
    assert [item["id"] for item in data["items"]] == [second["id"], first["id"]]
    item = data["items"][0]
    assert set(item) == set(HISTORY_FIELDS)
    assert item["score"] == second["score"] and item["label"] == second["label"]


def test_summary_keeps_top_three_factors() -> None:
    """``make_summary`` keeps the first three factors, copied."""
    factors = [{"field": f"f{i}", "label": "l", "direction": "increases", "contribution": 1.0} for i in range(5)]
    result = {**_summary(1), "factors": factors, "model_version": "v", "notice": "n"}
    summary = make_summary(result)
    assert tuple(summary) == HISTORY_FIELDS and len(summary["factors"]) == 3
    summary["factors"][0]["field"] = "changed"
    assert factors[0]["field"] == "f0"


def test_limit_and_invalid_limit(client: TestClient) -> None:
    """``?limit=`` returns the newest N; 0 and 201 are 422."""
    for i in range(5):
        history.record_prediction(_summary(i))
    data = client.get("/api/predictions?limit=2").json()
    assert [item["id"] for item in data["items"]] == ["p_0004", "p_0003"] and data["count"] == 2
    assert client.get("/api/predictions?limit=0").status_code == 422
    assert client.get("/api/predictions?limit=201").status_code == 422


def test_delete_then_404(client: TestClient) -> None:
    """DELETE removes the item with 204 and an empty body; deleting again is 404 NOT_FOUND."""
    created = client.post("/api/predict", json=_body()).json()
    response = client.delete(f"/api/predictions/{created['id']}")
    assert response.status_code == 204 and response.content == b""
    assert client.get("/api/predictions").json()["count"] == 0
    again = client.delete(f"/api/predictions/{created['id']}")
    assert again.status_code == 404
    assert again.json() == {"detail": "Prediction not found.", "code": "NOT_FOUND"}
    assert client.delete("/api/predictions/p_unknown").status_code == 404


def test_cap_drops_the_oldest() -> None:
    """A store over capacity keeps the newest entries only, and the default cap is 200."""
    store = HistoryStore(max_items=3)
    for i in range(5):
        store.add(_summary(i))
    assert [item["id"] for item in store.list()] == ["p_0004", "p_0003", "p_0002"] and len(store) == 3
    assert history.MAX_HISTORY == 200


def test_returned_entries_are_copies() -> None:
    """Changing a listed entry does not change the store."""
    store = HistoryStore()
    store.add(_summary(1))
    store.list()[0]["factors"][0]["field"] = "changed"
    assert store.list()[0]["factors"][0]["field"] == "velocity_6h"


def test_concurrent_add_list_delete() -> None:
    """Parallel writers, readers and deleters leave a consistent, bounded store (lock smoke test)."""
    store = HistoryStore(max_items=50)
    errors: list[Exception] = []

    def worker(offset: int) -> None:
        """Add, list and delete entries in a loop, collecting any exception."""
        try:
            for i in range(200):
                store.add(_summary(offset * 1000 + i))
                store.list(limit=10)
                if i % 3 == 0:
                    store.delete(f"p_{offset * 1000 + i:04d}")
        except Exception as exc:  # recorded and asserted below
            errors.append(exc)

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert not errors and len(store) <= 50
    assert len({item["id"] for item in store.list()}) == len(store)


def test_history_is_cleared_when_the_app_starts(client: TestClient) -> None:
    """A new app lifespan (a restart) starts with an empty history."""
    history.record_prediction(_summary(1))
    with TestClient(create_app()) as fresh:
        assert fresh.get("/api/predictions").json() == {"items": [], "count": 0}


def test_no_application_values_are_stored_or_written(client: TestClient, tmp_path, monkeypatch) -> None:
    """After several predictions the store, app state and API output hold no submitted values or keys (NFR004)."""
    distinctive = {"name_email_similarity": 0.123456789, "velocity_6h": 4321.987, "session_length_in_minutes": 67.7654321}
    monkeypatch.chdir(tmp_path)
    before = _files()
    for _ in range(3):
        assert client.post("/api/predict", json=_body(record=True, **distinctive)).status_code == 200

    stored = client.app.state.history.list()
    blob = json.dumps(stored) + json.dumps(client.get("/api/predictions").json())
    state = json.dumps({k: repr(v) for k, v in client.app.state._state.items() if k not in {"model", "history"}})
    for text in (blob, state):
        for name, value in distinctive.items():
            assert str(value) not in text and name not in text
    # Entries hold only the D1 keys, and factors only the factor keys.
    assert all(set(item) == set(HISTORY_FIELDS) for item in stored)
    assert all(set(f) == {"field", "label", "direction", "contribution"} for item in stored for f in item["factors"])
    # No application field name other than a factor's own field appears in an entry.
    factor_fields = {f["field"] for item in stored for f in item["factors"]}
    for name in set(_body()["application"]) - factor_fields:
        assert f'"{name}"' not in blob

    # Nothing was written to disk: the working directory is empty and no backend file appeared.
    assert list(tmp_path.iterdir()) == []
    assert _files() - before == set()


def test_history_routes_are_documented(client: TestClient) -> None:
    """The OpenAPI schema lists both routes with the predictions tag."""
    paths = client.get("/openapi.json").json()["paths"]
    assert "get" in paths["/api/predictions"] and "delete" in paths["/api/predictions/{prediction_id}"]
    assert paths["/api/predictions"]["get"]["tags"] == ["predictions"]
