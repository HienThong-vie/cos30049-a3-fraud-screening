"""Parser tests for the assistant's file analysis (H12): each of the seven formats, built in memory.

Each sample is built with the same library the parser reads it with (openpyxl, python-docx, python-pptx,
PyMuPDF, csv, json) and checked for its tables, row locations, text blocks, headings, formulas and metadata.
The PDF author is set on purpose and must never be read.

Requirement links: FR009 (file endpoint), NFR004 (in memory only).
"""

from __future__ import annotations

import json

import pytest

from app.services.files import parsers
from app.services.files.detect import FileRejected
from app.services.files.parsers import parse
from model.bundle import RAW_FIELDS
from tests.files_helpers import cases, samples


def test_csv_table_rows_and_locations():
    """CSV: one table, the header row kept, data rows numbered from 1."""
    parsed = parse("csv", samples().build_csv(cases()))
    assert parsed.format == "csv" and len(parsed.tables) == 1
    table = parsed.tables[0]
    assert table.headers[:26] == list(RAW_FIELDS)
    assert len(table.rows) == 11
    assert table.row_where[0] == "row 1" and table.row_where[-1] == "row 11"


def test_csv_semicolon_delimiter_and_cp1252_text():
    """The delimiter is sniffed and Windows-1252 text is decoded."""
    data = "name;note\nA;caf\xe9 visit\nB;other\n".encode("cp1252")
    table = parse("csv", data).tables[0]
    assert table.headers == ["name", "note"]
    assert table.rows[0] == ["A", "caf\xe9 visit"]


def test_xlsx_sheets_values_and_formulas():
    """XLSX: one table per sheet, sheet-row locations, formula cells counted, values read."""
    parsed = parse("xlsx", samples().build_xlsx(cases()))
    assert parsed.sheets == 2 and parsed.headings == ["Applications", "Notes"]
    apps = parsed.tables[0]
    assert apps.where == "Applications" and len(apps.rows) == 10
    # Sheet row 2 is the first data row (row 1 holds the headers).
    assert apps.row_where[0] == "Applications, row 2"
    assert len(parsed.formulas) == 10 and parsed.formulas[0].startswith("Applications!")


def test_docx_paragraphs_headings_and_breaks():
    """DOCX: headings from styles, one block per paragraph with its number."""
    parsed = parse("docx", samples().build_docx(cases()))
    assert parsed.headings == ["Case notes", "Application under review"]
    places = [block.where for block in parsed.blocks if block.text]
    assert places[0] == "paragraph 1"
    assert any("velocity_6h:" in block.text for block in parsed.blocks)


def test_docx_table_is_read():
    """A Word table becomes a table with 'table k, row r' locations."""
    import io

    import docx

    document = docx.Document()
    grid = document.add_table(rows=3, cols=2)
    for r, row in enumerate([["field", "value"], ["a", "1"], ["b", "2"]]):
        for c, text in enumerate(row):
            grid.cell(r, c).text = text
    out = io.BytesIO()
    document.save(out)
    table = parse("docx", out.getvalue()).tables[0]
    assert table.headers == ["field", "value"] and table.row_where == ["table 1, row 1", "table 1, row 2"]


def test_pdf_pages_title_and_no_author():
    """PDF: text per page, page count and title; the author is never part of the result."""
    parsed = parse("pdf", samples().build_pdf(cases()))
    assert parsed.pages == 2 and parsed.title == "Synthetic case notes"
    assert [block.where for block in parsed.blocks] == ["page 1", "page 2"]
    assert "Example Analyst" not in repr(parsed)


def test_pptx_slides_tables_and_notes():
    """PPTX: slide titles as headings, the table with slide locations, and the speaker notes."""
    parsed = parse("pptx", samples().build_pptx(cases()))
    assert parsed.slides == 2 and parsed.headings == ["Weekly fraud review", "Applications"]
    table = parsed.tables[0]
    assert table.where == "slide 2, table 1" and table.row_where[0] == "slide 2, table 1, row 1"
    assert any(block.where == "slide 1 notes" for block in parsed.blocks)


def test_json_lists_become_tables_and_strings_text():
    """JSON: a list of objects is a table with path locations; strings are text with their path."""
    parsed = parse("json", samples().build_json(cases()))
    table = parsed.tables[0]
    assert table.where == "applications" and table.row_where == ["applications[0]", "applications[1]", "applications[2]"]
    assert "customer_age" in table.headers
    assert [block.where for block in parsed.blocks] == ["case_id", "notes"]
    assert parsed.headings == ["case_id", "notes", "applications"]


def test_json_single_object_is_one_row():
    """A flat top-level object is one record located at '$'."""
    table = parse("json", json.dumps(cases()[0]).encode()).tables[0]
    assert table.row_where == ["$"] and len(table.rows) == 1


def test_txt_blocks_lines_and_headings():
    """TXT: blocks split by blank lines, located by their first line; markdown headings kept."""
    parsed = parse("txt", samples().build_txt(cases()))
    assert parsed.headings == ["Case notes"]
    texts = [block for block in parsed.blocks if block.text]
    assert texts[0].where == "line 1"


def test_text_is_capped(monkeypatch):
    """Free text stops at the character limit and is marked as truncated."""
    monkeypatch.setattr(parsers, "MAX_TEXT_CHARS", 50)
    parsed = parse("txt", ("word " * 100).encode())
    assert parsed.text_chars == 50 and parsed.text_truncated


@pytest.mark.parametrize("fmt", ["pdf", "docx", "pptx", "xlsx"])
def test_damaged_container_is_unreadable(fmt):
    """Library errors become a fixed 422 message that never quotes the file."""
    with pytest.raises(FileRejected) as caught:
        parse(fmt, b"%PDF-1.7 garbage" if fmt == "pdf" else b"PK\x03\x04garbage")
    assert caught.value.status == 422 and caught.value.kind == "file_unreadable"
    assert "garbage" not in caught.value.message
