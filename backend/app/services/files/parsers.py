"""Parse each of the seven formats into one ``ParsedFile`` shape, entirely in memory.

Every parser returns the same structure so the rest of the pipeline does not care about the format:

- ``blocks``: free text with a readable location (``page 2``, ``paragraph 5``, ``slide 3 notes``, ``line 12``);
- ``tables``: header row, data rows and a location per row (``Sheet1, row 5``, ``page 2, table 1, row 3``);
- ``headings``, a formula count with locations, and ``meta`` (pages, sheets, slides, title).

Libraries: PyMuPDF for PDF, the ``csv`` module for CSV, openpyxl (read-only) for XLSX, python-docx for DOCX
and python-pptx for PPTX. No parser writes to disk. PDF metadata is limited to the title: the author field
is personal data and is never read into the result.

Any library error on a damaged file becomes a 422 ``file_unreadable`` in ``parse``; the message never
includes the library's text, which could quote the file.
"""

from __future__ import annotations

import csv
import io
import json
from dataclasses import dataclass, field
from typing import Any

from app.services.files.detect import FileRejected, decode_text, too_complex, unreadable
from app.services.files.limits import MAX_JSON_DEPTH, MAX_PAGES, MAX_SLIDES, MAX_TABLE_ROWS, MAX_TEXT_CHARS


@dataclass
class Block:
    """A piece of free text and where it is in the file."""

    text: str
    where: str


@dataclass
class Table:
    """A table: its header names, data rows (cells as found) and one readable location per row."""

    headers: list[str]
    rows: list[list[Any]]
    where: str
    row_where: list[str]


@dataclass
class ParsedFile:
    """The common result of every parser. Lives only for one request (NFR004)."""

    format: str
    blocks: list[Block] = field(default_factory=list)
    tables: list[Table] = field(default_factory=list)
    headings: list[str] = field(default_factory=list)
    formulas: list[str] = field(default_factory=list)
    pages: int | None = None
    sheets: int | None = None
    slides: int | None = None
    title: str | None = None
    #: Characters of free text kept (after the ``MAX_TEXT_CHARS`` cut).
    text_chars: int = 0
    text_truncated: bool = False

    def add_block(self, text: str, where: str) -> None:
        """Keep a text block, stopping once ``MAX_TEXT_CHARS`` characters have been kept."""
        text = (text or "").strip()
        if not text or self.text_truncated:
            return
        room = MAX_TEXT_CHARS - self.text_chars
        if len(text) > room:
            text = text[:room]
            self.text_truncated = True
        self.blocks.append(Block(text, where))
        self.text_chars += len(text)


def _cell(value: Any) -> Any:
    """Normalise a cell: strip text, keep numbers and booleans as they are, turn blanks into None."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def _table_from_grid(grid: list[list[Any]], where: str, row_label) -> Table | None:
    """Build a ``Table`` from a grid whose first non-empty row is the header.

    Args:
        grid: Rows of cells.
        where: Location of the table, for example ``page 2, table 1``.
        row_label: Function ``(data_index, grid_index) -> str`` giving each data row's location.
    """
    rows = [[_cell(value) for value in row] for row in grid]
    start = next((i for i, row in enumerate(rows) if any(value is not None for value in row)), None)
    if start is None:
        return None
    headers = ["" if value is None else str(value) for value in rows[start]]
    data, labels = [], []
    for offset, row in enumerate(rows[start + 1:], start=1):
        if not any(value is not None for value in row):
            continue  # blank rows are layout, not records
        if len(data) >= MAX_TABLE_ROWS:
            break
        data.append(row)
        labels.append(row_label(len(data), start + offset))
    return Table(headers, data, where, labels)


# ---------------------------------------------------------------------------------------------- PDF


def parse_pdf(data: bytes) -> ParsedFile:
    """Text per page, tables found by PyMuPDF, the outline as headings and the document title."""
    import pymupdf  # imported here so the API starts quickly and only file analysis pays for it

    # find_tables prints a one-off hint about an optional layout package to stdout; the server log should
    # only hold request lines, so the hint is switched off.
    pymupdf.no_recommend_layout()
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception:
        raise unreadable() from None
    with doc:
        if doc.needs_pass:
            raise FileRejected(422, "file_encrypted", "The PDF is password-protected. Remove the password and try again.")
        if doc.page_count > MAX_PAGES:
            raise too_complex(f"The PDF has more than {MAX_PAGES} pages.")
        title = ((doc.metadata or {}).get("title") or "").strip() or None
        parsed = ParsedFile("pdf", pages=doc.page_count, title=title[:200] if title else None)
        parsed.headings = [str(entry[1]).strip() for entry in doc.get_toc() if str(entry[1]).strip()][:50]
        for number, page in enumerate(doc, start=1):
            parsed.add_block(page.get_text(), f"page {number}")
            for t_index, found in enumerate(page.find_tables().tables, start=1):
                grid = found.extract()
                # An "external" header sits above the table body; otherwise the first row is the header.
                if found.header.external:
                    grid = [found.header.names] + grid
                where = f"page {number}, table {t_index}"
                table = _table_from_grid(grid, where, lambda i, _g, w=where: f"{w}, row {i}")
                if table:
                    parsed.tables.append(table)
    return parsed


# ---------------------------------------------------------------------------------------------- CSV


def parse_csv(data: bytes) -> ParsedFile:
    """One table; the delimiter (comma, semicolon, tab or bar) is sniffed from the first lines."""
    text = decode_text(data)
    sample = text[:8192]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    try:
        grid = list(csv.reader(io.StringIO(text), dialect))
    except csv.Error:
        raise unreadable("The CSV could not be read. Check its quotes and separators.") from None
    parsed = ParsedFile("csv")
    # Data row n of the CSV is reported as "row n" (the header is not counted).
    table = _table_from_grid(grid, "", lambda i, _g: f"row {i}")
    if table:
        parsed.tables.append(table)
    return parsed


# --------------------------------------------------------------------------------------------- XLSX


def parse_xlsx(data: bytes) -> ParsedFile:
    """One table per sheet (values), plus the location of every formula cell.

    openpyxl is opened twice in read-only mode: ``data_only=True`` gives the cached values, and
    ``data_only=False`` shows which cells hold a formula. Only the formula locations are kept.
    """
    from openpyxl import load_workbook

    try:
        values_book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        formula_book = load_workbook(io.BytesIO(data), read_only=True, data_only=False)
    except Exception:
        raise unreadable() from None
    try:
        parsed = ParsedFile("xlsx", sheets=len(values_book.sheetnames))
        parsed.headings = [str(name) for name in values_book.sheetnames]
        for name in values_book.sheetnames:
            grid = []
            for row in values_book[name].iter_rows(values_only=True):
                grid.append(list(row))
                if len(grid) > MAX_TABLE_ROWS + 1:
                    break
            # The sheet row number (1-based, header included) is what the analyst sees in Excel.
            table = _table_from_grid(grid, str(name), lambda _i, g, s=name: f"{s}, row {g + 1}")
            if table:
                parsed.tables.append(table)
            for r_index, row in enumerate(formula_book[name].iter_rows(), start=1):
                if r_index > MAX_TABLE_ROWS + 1:
                    break
                for cell in row:
                    if isinstance(cell.value, str) and cell.value.startswith("="):
                        parsed.formulas.append(f"{name}!{cell.coordinate}")
    except FileRejected:
        raise
    except Exception:
        raise unreadable() from None
    finally:
        values_book.close()
        formula_book.close()
    return parsed


# --------------------------------------------------------------------------------------------- DOCX


def parse_docx(data: bytes) -> ParsedFile:
    """Paragraphs (one block each), headings from the Title and Heading styles, and every table."""
    import docx

    try:
        document = docx.Document(io.BytesIO(data))
    except Exception:
        raise unreadable() from None
    parsed = ParsedFile("docx")
    for number, paragraph in enumerate(document.paragraphs, start=1):
        text = paragraph.text.strip()
        if not text:
            # An empty paragraph separates key-value blocks, so keep it as a break marker.
            parsed.blocks.append(Block("", f"paragraph {number}"))
            continue
        style = (paragraph.style.name if paragraph.style is not None else "") or ""
        if style.startswith("Heading") or style == "Title":
            parsed.headings.append(text[:200])
        parsed.add_block(text, f"paragraph {number}")
    for t_index, doc_table in enumerate(document.tables, start=1):
        grid = [[cell.text for cell in row.cells] for row in doc_table.rows]
        where = f"table {t_index}"
        table = _table_from_grid(grid, where, lambda i, _g, w=where: f"{w}, row {i}")
        if table:
            parsed.tables.append(table)
    return parsed


# ---------------------------------------------------------------------------------------------- TXT


def parse_txt(data: bytes) -> ParsedFile:
    """Paragraphs separated by blank lines; each block's location is its first line number."""
    text = decode_text(data)
    parsed = ParsedFile("txt")
    lines = text.splitlines()
    start, chunk = 0, []
    for number, line in enumerate(lines + [""], start=1):
        if line.strip():
            if not chunk:
                start = number
            chunk.append(line.rstrip())
            if line.lstrip().startswith("#"):
                parsed.headings.append(line.strip().lstrip("#").strip()[:200])
            continue
        if chunk:
            parsed.add_block("\n".join(chunk), f"line {start}")
            # A blank line ends a key-value block as well as a paragraph.
            parsed.blocks.append(Block("", f"line {number}"))
            chunk = []
    return parsed


# --------------------------------------------------------------------------------------------- JSON


def _depth(value: Any) -> int:
    """Nesting depth of a JSON value, computed without recursion (a deep file cannot exhaust the stack)."""
    deepest, stack = 0, [(value, 1)]
    while stack:
        item, level = stack.pop()
        if isinstance(item, (dict, list)):
            deepest = max(deepest, level)
            if deepest > MAX_JSON_DEPTH:
                return deepest
            children = item.values() if isinstance(item, dict) else item
            stack.extend((child, level + 1) for child in children)
    return deepest


def parse_json(data: bytes) -> ParsedFile:
    """Lists of objects become tables, a lone object with fields becomes a one-row table, strings become text.

    Locations are JSON paths: ``applications[3]`` (index from 0, as in the file), ``case.notes``.
    """
    try:
        document = json.loads(decode_text(data))
    except RecursionError:
        raise too_complex(f"The JSON is nested more than {MAX_JSON_DEPTH} levels deep.") from None
    except ValueError:
        raise unreadable("The JSON could not be read. Check that it is valid JSON.") from None
    if _depth(document) > MAX_JSON_DEPTH:
        raise too_complex(f"The JSON is nested more than {MAX_JSON_DEPTH} levels deep.")
    parsed = ParsedFile("json")
    if isinstance(document, dict):
        parsed.headings = [str(key)[:100] for key in list(document)[:50]]

    def table_from_objects(objects: list[dict], path: str, single: bool = False) -> None:
        """Add one table whose columns are the union of the objects' keys, in first-seen order.

        ``single`` marks a lone top-level object: its one row is located at the path itself.
        """
        headers: list[str] = []
        for obj in objects:
            headers.extend(key for key in obj if key not in headers)
        rows = [[obj.get(key) for key in headers] for obj in objects[:MAX_TABLE_ROWS]]
        labels = [path] if single else [f"{path}[{index}]" for index in range(len(rows))]
        parsed.tables.append(Table(headers, rows, path, labels))

    # Iterative walk in document order. Table cells are not walked again: the signal rules read the text
    # cells of tables themselves, skipping model-field and protected columns.
    stack: list[tuple[Any, str]] = [(document, "$")]
    while stack:
        value, path = stack.pop()
        if isinstance(value, list):
            objects = [item for item in value if isinstance(item, dict)]
            if objects and len(objects) == len(value):
                table_from_objects(objects, path)
                continue
            stack.extend((item, f"{path}[{index}]") for index, item in reversed(list(enumerate(value))))
        elif isinstance(value, dict):
            if path == "$" and not any(isinstance(item, (dict, list)) for item in value.values()):
                # A single flat object at the top, such as one application.
                table_from_objects([value], path, single=True)
                continue
            for key, item in reversed(list(value.items())):
                stack.append((item, str(key) if path == "$" else f"{path}.{key}"))
        elif isinstance(value, str):
            parsed.add_block(value, path)
    return parsed


# --------------------------------------------------------------------------------------------- PPTX


def _shape_items(shapes):
    """Yield every shape, opening group shapes (they can nest)."""
    for shape in shapes:
        if getattr(shape, "shape_type", None) is not None and shape.shape_type == 6:  # MSO_SHAPE_TYPE.GROUP
            yield from _shape_items(shape.shapes)
        else:
            yield shape


def parse_pptx(data: bytes) -> ParsedFile:
    """Text of every shape, slide titles as headings, tables and the speaker notes, slide by slide."""
    from pptx import Presentation

    try:
        deck = Presentation(io.BytesIO(data))
    except Exception:
        raise unreadable() from None
    slides = list(deck.slides)
    if len(slides) > MAX_SLIDES:
        raise too_complex(f"The presentation has more than {MAX_SLIDES} slides.")
    parsed = ParsedFile("pptx", slides=len(slides))
    for number, slide in enumerate(slides, start=1):
        title_shape = slide.shapes.title
        if title_shape is not None and title_shape.has_text_frame and title_shape.text_frame.text.strip():
            parsed.headings.append(title_shape.text_frame.text.strip()[:200])
        t_index = 0
        for shape in _shape_items(slide.shapes):
            if getattr(shape, "has_table", False) and shape.has_table:
                t_index += 1
                grid = [[cell.text for cell in row.cells] for row in shape.table.rows]
                where = f"slide {number}, table {t_index}"
                table = _table_from_grid(grid, where, lambda i, _g, w=where: f"{w}, row {i}")
                if table:
                    parsed.tables.append(table)
            elif getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                parsed.add_block(shape.text_frame.text, f"slide {number}")
        if slide.has_notes_slide:
            parsed.add_block(slide.notes_slide.notes_text_frame.text, f"slide {number} notes")
    return parsed


PARSERS = {
    "pdf": parse_pdf,
    "csv": parse_csv,
    "xlsx": parse_xlsx,
    "docx": parse_docx,
    "txt": parse_txt,
    "json": parse_json,
    "pptx": parse_pptx,
}


def parse(fmt: str, data: bytes) -> ParsedFile:
    """Parse checked bytes of format ``fmt`` (from ``detect_format``).

    Raises:
        FileRejected: 422 for a damaged, encrypted or too complex file.
    """
    try:
        return PARSERS[fmt](data)
    except FileRejected:
        raise
    except Exception:
        # The library's message may quote the file, so only a fixed message leaves this function.
        raise unreadable() from None
