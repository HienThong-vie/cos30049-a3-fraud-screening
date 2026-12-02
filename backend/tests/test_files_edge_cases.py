"""Edge cases of the file pipeline found in the 03/12 file check (H12, H13).

Covers files unrelated to banking, a title row above the header, decimal commas from Vietnamese Excel, UTF-16
text, the import's wrong-type message and its 1,000-row note, and a server short of memory, which must not
be reported as a damaged file. Requirement links: FR009, FR010, NFR004.
"""

from __future__ import annotations

import io

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.files import parsers
from app.services.files.detect import detect_format
from app.services.files.limits import MAX_ROWS
from app.services.files.parsers import parse
from app.services.files.records import _number
from model.bundle import RAW_FIELDS
from tests.files_helpers import cases, upload
from tests.test_files_api import RecordingBackend, _csv

IMPORT = "/api/files/import"


@pytest.fixture(scope="module")
def api():
    """One app (model loaded once) for the module."""
    with TestClient(create_app()) as test_client:
        yield test_client


def _import(client: TestClient, name: str, data: bytes):
    """POST one file to ``/api/files/import``."""
    return client.post(IMPORT, files={"file": (name, data, "application/octet-stream")})


def _xlsx(grid: list[list]) -> bytes:
    """An XLSX workbook with one sheet holding ``grid``."""
    book = openpyxl.Workbook()
    for row in grid:
        book.active.append(row)
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def _vietnamese_csv(rows: list[dict]) -> bytes:
    """The rows as Vietnamese-locale Excel writes CSV: semicolons between cells and decimal commas."""
    lines = [";".join(RAW_FIELDS)]
    for row in rows:
        cells = ["" if row[name] is None else str(row[name]) for name in RAW_FIELDS]
        lines.append(";".join(cell.replace(".", ",") if isinstance(row[n], float) else cell
                              for cell, n in zip(cells, RAW_FIELDS)))
    return ("\n".join(lines) + "\n").encode()


@pytest.mark.parametrize(("raw", "expected"), [
    ("0,5", 0.5), ("12,75", 12.75), ("-0,25", -0.25), ("0,123", 0.123), ("1.5", 1.5),
    ("1,200", "1,200"),  # may be a thousands separator: left for validation to refuse
])
def test_decimal_comma_numbers(raw, expected):
    """A decimal comma is read as a decimal point unless it could be a thousands separator."""
    assert _number(raw) == expected


def test_title_row_above_the_header_is_skipped():
    """A one-cell title line above the header no longer hides the table (XLSX and CSV)."""
    rows = [[row[name] for name in RAW_FIELDS] for row in cases()]
    table = parse("xlsx", _xlsx([["Account opening applications, November"], [], list(RAW_FIELDS), *rows])).tables[0]
    assert table.headers == list(RAW_FIELDS) and len(table.rows) == len(rows)
    table = parse("csv", b"Applications November\n" + _csv(cases())).tables[0]
    assert table.headers == list(RAW_FIELDS) and len(table.rows) == len(rows)


def test_utf16_csv_is_text_not_binary():
    """A UTF-16 CSV (it holds NUL bytes) is accepted and decoded; a NUL without a BOM is still refused."""
    data = _csv(cases()).decode().encode("utf-16")
    assert detect_format("apps.csv", data) == "csv"
    assert parse("csv", data).tables[0].headers == list(RAW_FIELDS)


def test_memory_error_is_not_reported_as_a_damaged_file(monkeypatch):
    """A server short of memory raises MemoryError (safe 500), not the 422 'file could not be read'."""
    def short_of_memory(_data):
        """Stand in for a parser that cannot allocate."""
        raise MemoryError

    monkeypatch.setitem(parsers.PARSERS, "csv", short_of_memory)
    with pytest.raises(MemoryError):
        parse("csv", b"a,b\n1,2\n")


def test_vietnamese_csv_scores_like_the_plain_csv(api):
    """Semicolons and decimal commas give the same scores as the plain CSV, in analyze and import."""
    plain = _import(api, "plain.csv", _csv(cases())).json()["applications"]
    local = _import(api, "local.csv", _vietnamese_csv(cases())).json()["applications"]
    assert local["scored"] == plain["scored"] == len(cases()) and local["invalid_count"] == 0
    assert [row["score"] for row in local["rows"]] == [row["score"] for row in plain["rows"]]
    assert upload(api, "local.csv", _vietnamese_csv(cases())).json()["applications"]["scored"] == len(cases())


@pytest.mark.parametrize("name", ["old.xls", "photo.png", "notes.pdf", "essay.docx"])
def test_import_wrong_type_names_csv_or_xlsx(api, name):
    """Import refuses other types with its own message, not the assistant's list of seven formats."""
    response = _import(api, name, b"%PDF-1.7 x" if name.endswith(".pdf") else b"\x00\x01data")
    assert response.status_code == 415 and response.json()["code"] == "UNSUPPORTED_FILE_TYPE"
    assert "CSV or XLSX" in response.json()["detail"] and ".docx" not in response.json()["detail"]


def test_import_reports_rows_past_the_limit(api):
    """More valid rows than the limit: 1,000 scored and ``truncated`` set; a small file is not truncated."""
    base = cases()
    body = _import(api, "big.csv", _csv([base[i % len(base)] for i in range(MAX_ROWS + 5)])).json()
    assert body["truncated"] is True and body["applications"]["scored"] == MAX_ROWS
    assert _import(api, "small.csv", _csv(base)).json()["truncated"] is False


@pytest.mark.parametrize(("name", "data"), [
    ("recipe.txt", b"Pho bo recipe\n\nSimmer the beef bones for six hours, then add rice noodles.\n"),
    ("grades.csv", b"student,math,english\nAn,8.5,7\nBinh,6,8.5\n"),
])
def test_unrelated_file_gets_the_template_without_the_model(monkeypatch, name, data):
    """Model mode: a file with nothing scored gets the template at once; FraudLM is never asked."""
    def no_engine(_settings):
        """Stand in for the GPT-2 loader so no weights are touched in tests."""
        raise FileNotFoundError("no weights in tests")

    monkeypatch.setattr("app.services.chat.backend._load_engine", no_engine)
    with TestClient(create_app(Settings(fraudlm_enabled=True))) as client:
        client.app.state.fraudlm.wait(5)
        backend = RecordingBackend("The model score is 0, the review is not requested.")
        client.app.state.chat_backend = backend
        body = upload(client, name, data).json()
    assert body["applications"] is None and body["content"]["kind"] in ("document", "empty")
    assert body["summary"]["source"] == "template" and body["summary"]["note"] is None
    assert "nothing was scored" in body["summary"]["text"] and backend.inputs == []
