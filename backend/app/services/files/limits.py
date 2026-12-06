"""Limits and the supported formats for file analysis (H12).

Every limit that bounds memory or CPU for one upload lives here, so the API (``GET /api/files/formats``), the
parsers and the tests read one set of numbers.
"""

from __future__ import annotations

from typing import Any

#: Largest upload accepted, in bytes (5 MB). The route reads at most one byte more to detect a larger file.
MAX_BYTES = 5 * 1024 * 1024
#: Most application records scored from one file; valid records after this are not read.
MAX_ROWS = 1000
#: Most PDF pages and PowerPoint slides read; a longer file is refused as too complex.
MAX_PAGES = 50
MAX_SLIDES = 100
#: Most characters of free text kept for the signal rules; longer text is cut off.
MAX_TEXT_CHARS = 200_000
#: Deepest JSON nesting accepted.
MAX_JSON_DEPTH = 20
#: Zip containers (XLSX, DOCX, PPTX): most uncompressed bytes and entries, against zip bombs.
MAX_ZIP_UNCOMPRESSED = 50 * 1024 * 1024
MAX_ZIP_ENTRIES = 2000
#: Most data rows read from one table or sheet (bounds the work on a 5 MB spreadsheet).
MAX_TABLE_ROWS = 5000

#: Response sizes (contract in docs/api-contract.md section 4.10).
MAX_ROWS_RETURNED = 200
MAX_FACTOR_ROWS = 50
ROW_FACTORS = 3
MAX_INVALID_ROWS = 20
MAX_COMMON_FACTORS = 5
MAX_SIGNAL_WHERE = 5
MAX_STEPS = 8
MAX_QUESTION_CHARS = 500
#: A table or key-value block counts as application records when this many headers map to model fields.
MIN_MAPPED_FIELDS = 5

#: The seven formats, in the order the front end lists them.
FORMATS: tuple[dict[str, Any], ...] = (
    {"format": "pdf", "extensions": [".pdf"], "label": "PDF", "extracts": "Text, page numbers, metadata"},
    {"format": "csv", "extensions": [".csv"], "label": "CSV", "extracts": "Headers, rows, columns"},
    {"format": "xlsx", "extensions": [".xlsx"], "label": "Excel", "extracts": "Sheets, cells, formulas"},
    {"format": "docx", "extensions": [".docx"], "label": "Word", "extracts": "Paragraphs, headings, tables"},
    {"format": "txt", "extensions": [".txt"], "label": "Text", "extracts": "Plain text"},
    {"format": "json", "extensions": [".json"], "label": "JSON", "extracts": "Nested structures"},
    {"format": "pptx", "extensions": [".pptx"], "label": "PowerPoint", "extracts": "Slides, text, tables"},
)

#: Extension (lower case, with dot) to format name.
EXTENSION_FORMATS: dict[str, str] = {ext: item["format"] for item in FORMATS for ext in item["extensions"]}


def formats_payload() -> dict[str, Any]:
    """Body of ``GET /api/files/formats``: the formats and the limits the front end checks before upload."""
    return {
        "formats": [dict(item, extensions=list(item["extensions"])) for item in FORMATS],
        "max_bytes": MAX_BYTES,
        "max_rows": MAX_ROWS,
        "max_pages": MAX_PAGES,
        "max_slides": MAX_SLIDES,
    }
