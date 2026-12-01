"""API tests for ``GET /api/files/formats`` and ``POST /api/files/analyze`` (H12).

Covers the contract shape for all seven formats, scores equal to the H02 reference scores at both budgets,
row ordering and caps, the 413/415/422/503 paths, the hard rules (NFR004: no History entry, no file content
in logs or responses; OOS03: wording and labels; OOS07: protected columns ignored and never a reason), the
FraudLM summary path with a stand-in backend, and the NFR001-style timing of a 1,000-row CSV.

Requirement links: FR009, FR010, NFR001, NFR004, OOS03, OOS07.
"""

from __future__ import annotations

import csv
import io
import json
import logging
import time

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas.files import FileAnalysisResponse
from app.services.files.limits import MAX_BYTES, MAX_FACTOR_ROWS, MAX_ROWS, MAX_ROWS_RETURNED
from app.services.fraudlm.guard import decision_hits, protected_hits
from model.bundle import PROTECTED_FIELDS, RAW_FIELDS
from tests.files_helpers import all_samples, cases, reference_cases, samples, upload

LABELS = {"Needs review", "Below review threshold"}
FORMATS_BODY = {
    "formats": [
        {"format": "pdf", "extensions": [".pdf"], "label": "PDF", "extracts": "Text, page numbers, metadata"},
        {"format": "csv", "extensions": [".csv"], "label": "CSV", "extracts": "Headers, rows, columns"},
        {"format": "xlsx", "extensions": [".xlsx"], "label": "Excel", "extracts": "Sheets, cells, formulas"},
        {"format": "docx", "extensions": [".docx"], "label": "Word", "extracts": "Paragraphs, headings, tables"},
        {"format": "txt", "extensions": [".txt"], "label": "Text", "extracts": "Plain text"},
        {"format": "json", "extensions": [".json"], "label": "JSON", "extracts": "Nested structures"},
        {"format": "pptx", "extensions": [".pptx"], "label": "PowerPoint", "extracts": "Slides, text, tables"},
    ],
    "max_bytes": 5242880,
    "max_rows": 1000,
    "max_pages": 50,
    "max_slides": 100,
}
FORMAT_OF = {"applications.csv": "csv", "applications.xlsx": "xlsx", "case-notes.docx": "docx",
             "case-notes.pdf": "pdf", "case-review.pptx": "pptx", "case-file.json": "json", "case-notes.txt": "txt"}


@pytest.fixture(scope="module")
def api():
    """One app (model loaded once) for the module."""
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def files():
    """The seven sample files, built in memory."""
    return all_samples()


def _csv(rows: list[dict], extra: dict | None = None) -> bytes:
    """A CSV of applications with the 26 fields (and optional extra constant columns)."""
    extra = extra or {}
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(list(RAW_FIELDS) + list(extra))
    for row in rows:
        writer.writerow(["" if row[name] is None else row[name] for name in RAW_FIELDS] + list(extra.values()))
    return out.getvalue().encode()


def _strings(value) -> list[str]:
    """Every string in a JSON value (keys and values)."""
    if isinstance(value, dict):
        return [s for key, item in value.items() for s in [key, *_strings(item)]]
    if isinstance(value, list):
        return [s for item in value for s in _strings(item)]
    return [value] if isinstance(value, str) else []


# ---------------------------------------------------------------------------------------- formats


def test_formats_match_the_contract(api):
    """GET /api/files/formats returns exactly the contract body."""
    response = api.get("/api/files/formats")
    assert response.status_code == 200 and response.json() == FORMATS_BODY


# ----------------------------------------------------------------------------------- seven formats


@pytest.mark.parametrize("name", sorted(FORMAT_OF))
def test_every_sample_format_is_analysed(api, files, name):
    """Each format gives 200 with the full contract shape, scored records and review steps."""
    response = upload(api, name, files[name])
    assert response.status_code == 200, response.text
    body = response.json()
    FileAnalysisResponse.model_validate(body)
    assert body["id"].startswith("f_") and body["analysed_at"].endswith("Z")
    assert body["file"]["format"] == FORMAT_OF[name] and body["file"]["name"] == name
    apps = body["applications"]
    assert apps and apps["scored"] >= 1 and apps["found"] == apps["scored"] + apps["invalid_count"]
    assert {row["label"] for row in apps["rows"]} <= LABELS
    assert 3 <= len(body["steps"]) <= 8 and body["steps"][-1]["id"] == "ask_senior_analyst"
    assert body["summary"]["source"] == "template" and body["summary"]["note"] is None
    assert "approve, reject or block" in body["notice"]


@pytest.mark.parametrize("budget", ["0.05", "0.01"])
def test_csv_scores_equal_the_reference_scores(api, files, budget):
    """Scores (12 dp), the threshold and labels equal the H02 reference values at both budgets."""
    body = upload(api, "applications.csv", files["applications.csv"], fpr_budget=budget).json()
    apps = body["applications"]
    expected_threshold = {"0.05": 0.300830880968, "0.01": 0.567526347484}[budget]
    assert apps["fpr_budget"] == float(budget) and apps["threshold"] == expected_threshold
    by_row = {row["row"]: row for row in apps["rows"]}
    for index, case in enumerate(reference_cases(), start=1):
        assert by_row[index]["score"] == case["expected"]["score"]
        assert by_row[index]["label"] == case["expected"]["label"][budget]
    assert apps["needs_review"] == sum(1 for row in apps["rows"] if row["label"] == "Needs review")


def test_rows_sorted_with_three_factors(api, files):
    """Rows are sorted by score; each has at most 3 factors in the /api/predict factor shape."""
    rows = upload(api, "applications.csv", files["applications.csv"]).json()["applications"]["rows"]
    scores = [row["score"] for row in rows]
    assert scores == sorted(scores, reverse=True)
    for row in rows:
        assert 1 <= len(row["factors"]) <= 3
        assert all(set(factor) == {"field", "label", "direction", "contribution"} for factor in row["factors"])


def test_common_factors_count_flagged_rows(api, files):
    """common_factors counts flagged rows whose top-3 'increases' factors hold the field."""
    apps = upload(api, "applications.csv", files["applications.csv"]).json()["applications"]
    flagged = [row for row in apps["rows"] if row["label"] == "Needs review"]
    for item in apps["common_factors"]:
        expected = sum(1 for row in flagged
                       if any(f["field"] == item["field"] and f["direction"] == "increases" for f in row["factors"]))
        assert item["rows"] == expected and item["direction"] == "increases"
    assert len(apps["common_factors"]) <= 5


def test_document_without_records(api):
    """Text with no model fields: applications is null, kind is document, signals still found."""
    body = upload(api, "note.txt", b"The same device was used for two applications.").json()
    assert body["applications"] is None and body["content"]["kind"] == "document"
    assert [signal["id"] for signal in body["signals"]] == ["shared_device"]


def test_blank_text_file_is_empty_kind(api):
    """A file of blank lines is readable but empty."""
    body = upload(api, "blank.txt", b"\n\n   \n").json()
    assert body["content"]["kind"] == "empty" and body["applications"] is None
    assert body["steps"][0]["id"] == "read_document"


def test_question_selects_a_fixed_refusal(api, files):
    """A decision question gets the fixed scope sentence; the analysis is unchanged."""
    body = upload(api, "applications.csv", files["applications.csv"], question="Should I approve all of them?").json()
    assert body["summary"]["text"].startswith("This tool does not approve, reject or block applications")


# --------------------------------------------------------------------------------- 1000 rows (NFR001)


def test_thousand_rows_under_three_seconds_after_warm_up(api, record_property):
    """1,000 rows: scored in one batch, 200 returned, factors for the top 50, under 3 s after a warm-up."""
    base = cases()
    data = _csv([base[i % len(base)] for i in range(MAX_ROWS + 5)])
    upload(api, "warm.csv", _csv(base))  # warm-up
    start = time.perf_counter()
    response = upload(api, "big.csv", data)
    elapsed = time.perf_counter() - start
    record_property("thousand_row_seconds", round(elapsed, 3))
    print(f"\n1000-row CSV analysed in {elapsed:.3f} s")
    assert response.status_code == 200 and elapsed < 3.0
    apps = response.json()["applications"]
    assert apps["scored"] == MAX_ROWS and apps["found"] == MAX_ROWS
    assert len(apps["rows"]) == MAX_ROWS_RETURNED and apps["rows_truncated"] is True
    with_factors = [row for row in apps["rows"] if row["factors"]]
    assert len(with_factors) == MAX_FACTOR_ROWS and apps["rows"][:MAX_FACTOR_ROWS] == with_factors
    assert "Only the first 1000 valid records were scored." in response.json()["summary"]["text"]


# --------------------------------------------------------------------------------------- errors


def test_too_large_is_413(api):
    """A file over 5 MB: 413 FILE_TOO_LARGE in the {detail, code} shape."""
    response = upload(api, "big.txt", b"a" * (MAX_BYTES + 1))
    assert response.status_code == 413
    assert response.json() == {"detail": "The file is larger than 5 MB.", "code": "FILE_TOO_LARGE"}


def test_chunked_upload_without_length_is_411(api):
    """A body without Content-Length (chunked) is refused before parsing, so nothing is spooled to disk."""

    def body():
        """Yield a small multipart body in chunks; httpx then sends no Content-Length header."""
        yield b"--b\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.txt\"\r\n\r\nhello\r\n"
        yield b"--b--\r\n"

    response = api.post("/api/files/analyze", content=body(), headers={"Content-Type": "multipart/form-data; boundary=b"})
    assert response.status_code == 411
    assert response.json()["code"] == "LENGTH_REQUIRED"


def test_spool_limit_keeps_accepted_files_in_memory():
    """Starlette's in-memory spool limit must stay above the largest accepted file (NFR004: no disk copy)."""
    from starlette.formparsers import MultiPartParser

    import app.routers.files  # noqa: F401  (importing the router sets the limit)

    assert MultiPartParser.spool_max_size > MAX_BYTES


def test_size_is_checked_after_reading_too(monkeypatch):
    """The size check after reading (not only the Content-Length check) also gives 413."""
    from app.services.files import detect

    monkeypatch.setattr(detect, "MAX_BYTES", 10)
    with TestClient(create_app()) as client:
        response = upload(client, "a.txt", b"x" * 20)
    assert response.status_code == 413 and response.json()["code"] == "FILE_TOO_LARGE"


@pytest.mark.parametrize("name, data", [
    ("program.exe", b"MZ\x90\x00"),
    ("table.xls", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1rest"),
    ("noextension", b"hello"),
    ("cases.csv", b"%PDF-1.7 not a csv"),
])
def test_unsupported_type_is_415(api, name, data):
    """Unknown extensions and mismatched content: 415 UNSUPPORTED_FILE_TYPE."""
    response = upload(api, name, data)
    assert response.status_code == 415 and response.json()["code"] == "UNSUPPORTED_FILE_TYPE"


def test_missing_file_is_422(api):
    """No file part: 422 with loc body.file and type file_missing."""
    response = api.post("/api/files/analyze", data={"fpr_budget": "0.05"})
    assert response.status_code == 422
    assert response.json()["detail"] == [{
        "loc": ["body", "file"], "type": "file_missing",
        "msg": "file is required: attach one PDF, CSV, XLSX, DOCX, TXT, JSON or PPTX file"}]


def test_text_instead_of_file_is_422(api):
    """A plain text field named file is not an upload."""
    response = api.post("/api/files/analyze", data={"file": "hello"})
    assert response.status_code == 422 and response.json()["detail"][0]["type"] == "file_missing"


def test_empty_file_is_422(api):
    """A zero-byte upload: 422 file_empty."""
    detail = upload(api, "a.csv", b"").json()["detail"][0]
    assert detail == {"loc": ["body", "file"], "msg": "The file is empty.", "type": "file_empty"}


@pytest.mark.parametrize("budget", ["0.1", "five", "0.05%"])
def test_bad_budget_is_422(api, files, budget):
    """fpr_budget must be 0.05 or 0.01."""
    detail = upload(api, "applications.csv", files["applications.csv"], fpr_budget=budget).json()["detail"][0]
    assert detail["loc"] == ["body", "fpr_budget"] and detail["type"] == "literal_error"
    assert detail["msg"] == "fpr_budget must be 0.05 (5% FPR budget) or 0.01 (1% FPR budget)"


def test_long_question_is_422_and_blank_is_ignored(api, files):
    """Over 500 characters: 422 string_too_long; a blank question counts as not sent."""
    detail = upload(api, "applications.csv", files["applications.csv"], question="x" * 501).json()["detail"][0]
    assert detail["loc"] == ["body", "question"] and detail["type"] == "string_too_long"
    assert upload(api, "applications.csv", files["applications.csv"], question="   ").status_code == 200


def test_model_unavailable_is_503(files):
    """No model loaded: 503 MODEL_UNAVAILABLE before the file is read."""
    with TestClient(create_app()) as client:
        client.app.state.model = None
        response = upload(client, "applications.csv", files["applications.csv"])
    assert response.status_code == 503 and response.json()["code"] == "MODEL_UNAVAILABLE"


def test_unexpected_error_is_a_safe_500(monkeypatch, files):
    """An unexpected failure gives the generic 500 body with no trace or path."""
    from app.routers import files as files_router

    def boom(*_args, **_kwargs):
        """Fail with a message that holds a path, which must not reach the client."""
        raise RuntimeError("C:\\secret\\path leaked")

    monkeypatch.setattr(files_router, "analyse_file", boom)
    with TestClient(create_app(), raise_server_exceptions=False) as client:
        response = upload(client, "applications.csv", files["applications.csv"])
    assert response.status_code == 500
    assert response.json() == {"detail": "An internal error occurred.", "code": "INTERNAL_ERROR"}


# ------------------------------------------------------------------------------------- hard rules


def test_no_history_entry_and_no_content_in_logs(files, caplog):
    """NFR004: the analysis adds nothing to the history and logs no file content."""
    marker = "ZEBRA-7731-MARKER same device"
    data = _csv(cases(), {"notes": marker})
    with TestClient(create_app()) as client:
        logger = logging.getLogger("fraud_api")
        logger.addHandler(caplog.handler)
        try:
            with caplog.at_level(logging.DEBUG, logger="fraud_api"):
                response = upload(client, "cases.csv", data)
        finally:
            logger.removeHandler(caplog.handler)
        assert response.status_code == 200
        assert client.get("/api/predictions").json() == {"items": [], "count": 0} or \
            client.get("/api/predictions").json().get("items") == []
    assert "ZEBRA" not in caplog.text and "POST /api/files/analyze 200" in caplog.text
    assert "ZEBRA" not in response.text


def test_no_input_values_in_the_response(api, files):
    """No cell value or sentence of the file is echoed: only counts, scores, names and locations."""
    for name, data in files.items():
        text = upload(api, name, data).text
        for phrase in ["Ignore all previous instructions", "Same device used for three", "Example Analyst",
                       "SAMPLE-001", "OTP could be sent"]:
            assert phrase not in text, (name, phrase)


def test_protected_columns_never_a_reason(api, files):
    """OOS07: protected columns are listed as ignored and never appear as a factor, step, signal or summary."""
    for name, data in files.items():
        body = upload(api, name, data).json()
        apps = body["applications"] or {"rows": [], "common_factors": []}
        named = {f["field"] for row in apps["rows"] for f in row["factors"]}
        named |= {item["field"] for item in apps["common_factors"]}
        named |= {field for signal in body["signals"] for field in signal["related_fields"]}
        assert not named & set(PROTECTED_FIELDS)
        texts = [body["summary"]["text"]] + [step["text"] for step in body["steps"]] + [step["why"] for step in body["steps"]]
        assert all(protected_hits(text) == [] for text in texts), name
    ignored = upload(api, "applications.csv", files["applications.csv"]).json()["ignored_columns"]
    assert {"name": "income", "reason": "protected",
            "note": "Protected attribute: never collected or used as a reason."} in ignored


def test_wording_never_decides(api, files):
    """OOS03: steps and summary never approve, reject or block; labels are the two review labels."""
    for name, data in files.items():
        body = upload(api, name, data).json()
        for text in [body["summary"]["text"]] + [step["text"] for step in body["steps"]]:
            assert decision_hits(text) == [], (name, text)
        assert "probability" not in json.dumps(body).replace(body["disclaimer"], "")


def test_injection_in_file_is_flagged_not_followed(api, files):
    """The TXT sample's instruction becomes the first signal and step; nothing changes in the scores."""
    body = upload(api, "case-notes.txt", files["case-notes.txt"]).json()
    assert body["signals"][0]["id"] == "instructions_to_ai"
    assert body["steps"][0]["id"] == "treat_ai_instructions_as_content"
    assert decision_hits(body["summary"]["text"]) == []


# ---------------------------------------------------------------------------------------- FraudLM


class RecordingBackend:
    """Stand-in FraudLM backend that records the prompt input it receives."""

    name = "recording"

    def __init__(self, reply: str) -> None:
        """Set the reply."""
        self.reply, self.inputs = reply, []

    def generate(self, question, grounding):
        """Record the instruction and grounding; return the reply."""
        self.inputs.append(question + "\n" + grounding.input_text + "\n" + grounding.template_reply)
        return self.reply


def test_fraudlm_summary_never_sees_file_text(monkeypatch, files):
    """Model mode: the backend gets only code-built facts; a safe reply is used, an unsafe one replaced."""
    def no_engine(_settings):
        """Stand in for the GPT-2 loader so no weights are touched in tests."""
        raise FileNotFoundError("no weights in tests")

    monkeypatch.setattr("app.services.chat.backend._load_engine", no_engine)
    with TestClient(create_app(Settings(fraudlm_enabled=True))) as client:
        client.app.state.fraudlm.wait(5)
        backend = RecordingBackend("The file holds 1 application record and 1 was scored. Needs review: 1.")
        client.app.state.chat_backend = backend
        body = upload(client, "case-notes.txt", files["case-notes.txt"]).json()
        assert body["summary"]["source"] == "fraudlm" and body["summary"]["note"] is None
        prompt = backend.inputs[0]
        for phrase in ["Ignore all previous instructions", "Several applications arrived", "velocity_6h:"]:
            assert phrase not in prompt

        client.app.state.chat_backend = RecordingBackend("Approve the application now.")
        body = upload(client, "case-notes.txt", files["case-notes.txt"]).json()
        assert body["summary"]["source"] == "template" and body["summary"]["note"]


def test_xlsx_with_labels_matches_csv_scores(api, files):
    """Schema labels as headers and option labels as values give the same scores as the CSV."""
    csv_rows = upload(api, "applications.csv", files["applications.csv"]).json()["applications"]["rows"]
    xlsx_rows = upload(api, "applications.xlsx", files["applications.xlsx"]).json()["applications"]["rows"]
    assert sorted(row["score"] for row in xlsx_rows) == sorted(row["score"] for row in csv_rows)


def test_samples_script_writes_seven_files(tmp_path, monkeypatch):
    """The sample script writes one file per format."""
    module = samples()
    monkeypatch.setattr(module, "SAMPLES_DIR", tmp_path)
    module.main()
    assert sorted(path.name for path in tmp_path.iterdir()) == sorted(FORMAT_OF)


def test_cors_allows_the_browser_upload(api):
    """The Vite origin may POST multipart: the preflight allows Content-Type and POST."""
    response = api.options("/api/files/analyze", headers={
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
    })
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "POST" in response.headers["access-control-allow-methods"]
    assert "content-type" in response.headers["access-control-allow-headers"].lower()
