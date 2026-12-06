"""API tests for ``POST /api/files/import`` (H13): CSV and XLSX rows come back with their 26 values.

Covers parity with ``/api/files/analyze`` and ``/api/predict``, the 411/413/415/422 paths, and NFR004 (nothing
stored, nothing logged). Requirement links: FR009, FR010, NFR004, OOS07.
"""

from __future__ import annotations

import logging

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.files.limits import MAX_BYTES
from model.bundle import RAW_FIELDS
from tests.files_helpers import all_samples, upload
from tests.test_files_api import _csv, cases

IMPORT = "/api/files/import"
SAMPLES = ["applications.csv", "applications.xlsx"]


@pytest.fixture(scope="module")
def api():
    """One app (model loaded once) for the module."""
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def files():
    """The seven sample files, built in memory."""
    return all_samples()


def _import(client: TestClient, name: str, data: bytes, **form: str):
    """POST one file (and optional form fields) to ``/api/files/import``."""
    return client.post(IMPORT, files={"file": (name, data, "application/octet-stream")}, data=form)


@pytest.mark.parametrize("name", SAMPLES)
def test_counts_match_analyze(api, files, name):
    """CSV and XLSX samples import with the same counts, scores and labels as /analyze."""
    imported = _import(api, name, files[name])
    analysed = upload(api, name, files[name])
    assert imported.status_code == 200
    body, other = imported.json(), analysed.json()
    for key in ("found", "scored", "needs_review", "below_threshold", "threshold", "fpr_budget", "invalid_count"):
        assert body["applications"][key] == other["applications"][key]
    assert [(r["row"], r["score"], r["label"]) for r in body["applications"]["rows"]] == [
        (r["row"], r["score"], r["label"]) for r in other["applications"]["rows"]]
    assert body["file"] == other["file"] and body["notice"] == other["notice"]
    assert set(body) == {"file", "applications", "truncated", "ignored_columns", "notice"}


@pytest.mark.parametrize("name", SAMPLES)
def test_rows_hold_exactly_the_26_fields(api, files, name):
    """Each row's application has the 26 raw fields and no protected or label column."""
    rows = _import(api, name, files[name]).json()["applications"]["rows"]
    assert rows
    for row in rows:
        assert set(row["application"]) == set(RAW_FIELDS) and len(row["application"]) == 26


def test_row_score_equals_predict(api, files):
    """A row's score and label are the same as POST /api/predict gives for its application."""
    rows = _import(api, "applications.csv", files["applications.csv"]).json()["applications"]["rows"]
    for row in rows[:3]:
        predicted = api.post("/api/predict", json={"application": row["application"], "fpr_budget": 0.05})
        assert predicted.status_code == 200
        assert predicted.json()["score"] == row["score"] and predicted.json()["label"] == row["label"]


def test_one_percent_budget_threshold(api, files):
    """fpr_budget=0.01 uses the 1% review threshold."""
    apps = _import(api, "applications.csv", files["applications.csv"], fpr_budget="0.01").json()["applications"]
    assert apps["fpr_budget"] == 0.01 and apps["threshold"] == round(0.567526347484, 12)


@pytest.mark.parametrize("name", ["case-notes.pdf", "case-file.json", "case-notes.docx"])
def test_other_formats_are_415(api, files, name):
    """Only CSV and XLSX are imported; other formats give 415 UNSUPPORTED_FILE_TYPE."""
    response = _import(api, name, files[name])
    assert response.status_code == 415 and response.json()["code"] == "UNSUPPORTED_FILE_TYPE"
    assert "CSV or XLSX" in response.json()["detail"]


def test_too_large_is_413(api):
    """A file over 5 MB: 413 FILE_TOO_LARGE."""
    response = _import(api, "big.csv", b"a" * (MAX_BYTES + 1))
    assert response.status_code == 413 and response.json()["code"] == "FILE_TOO_LARGE"


def test_missing_file_is_422(api):
    """No file part: 422 with loc body.file and type file_missing."""
    response = api.post(IMPORT, data={"fpr_budget": "0.05"})
    assert response.status_code == 422 and response.json()["detail"][0]["type"] == "file_missing"


def test_bad_budget_is_422(api, files):
    """fpr_budget must be 0.05 or 0.01."""
    detail = _import(api, "applications.csv", files["applications.csv"], fpr_budget="0.1").json()["detail"][0]
    assert detail["loc"] == ["body", "fpr_budget"] and detail["type"] == "literal_error"


def test_no_matching_columns_gives_null_applications(api):
    """A CSV whose columns are not model fields has applications null."""
    response = _import(api, "other.csv", b"colour,shape\nred,round\n")
    assert response.status_code == 200 and response.json()["applications"] is None


def test_analyze_rows_have_no_application_key(api, files):
    """/analyze is unchanged: its rows never carry input values."""
    rows = upload(api, "applications.csv", files["applications.csv"]).json()["applications"]["rows"]
    assert rows and all("application" not in row for row in rows)


def test_no_history_entry_and_no_content_in_logs(caplog):
    """NFR004: an import adds nothing to the history and logs no cell value."""
    data = _csv(cases(), {"notes": "ZEBRA-7731-MARKER"})
    with TestClient(create_app()) as client:
        logger = logging.getLogger("fraud_api")
        logger.addHandler(caplog.handler)
        try:
            with caplog.at_level(logging.DEBUG, logger="fraud_api"):
                response = _import(client, "cases.csv", data)
        finally:
            logger.removeHandler(caplog.handler)
        assert response.status_code == 200
        assert client.get("/api/predictions").json()["items"] == []
    assert "ZEBRA" not in caplog.text and "POST /api/files/import 200" in caplog.text
