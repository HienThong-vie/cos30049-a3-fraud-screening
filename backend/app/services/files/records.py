"""Find application records in a parsed file and turn each one into a validated 26-field application.

Records come from two places:

- **tables** (CSV, sheets, PDF/DOCX/PPTX tables, JSON lists of objects) whose headers name at least
  ``MIN_MAPPED_FIELDS`` model fields;
- **key-value blocks**: runs of consecutive ``name: value`` (or ``name = value``) lines in the text with at
  least ``MIN_MAPPED_FIELDS`` model fields.

A header maps to a field by its name or its schema label, compared after normalising (lower case, every
run of other characters turned into ``_``), so ``Velocity 6h``, ``velocity_6h`` and
``Application velocity (6 hours)`` all map to ``velocity_6h``.

Cells arrive as text (CSV, DOCX), numbers (XLSX, JSON) or booleans, so each is coerced by the field's kind
before the shared ``check_field`` rule (``model/validation.py``) validates it:

- number and int: numeric text is parsed; whole floats become ints for ``int`` fields;
- binary: ``1/0``, ``true/false`` and ``yes/no`` become 1 or 0;
- category: the option code or its schema label, in any case, becomes the code;
- missing: an empty cell is ``None``; the BAF ``-1`` code becomes ``None`` for the sentinel columns, and any
  negative ``intended_balcon_amount`` becomes ``None`` (the A2 cleaning rules in ``ai4cyber.constants``).

Columns that are not model inputs are listed in ``ignored`` with a reason: ``protected`` for age, income and
employment (OOS07; their cells are never read), ``not_a_model_input`` for ``fraud_bool``, ``month`` and
``device_fraud_count``, and ``unknown`` for the rest. Error messages come from ``check_field`` and never quote
the cell's value (NFR004).
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

from app.services.files.limits import MAX_ROWS, MIN_MAPPED_FIELDS
from app.services.files.parsers import Block, ParsedFile, Table
from model.bundle import RAW_FIELDS
from model.validation import check_field, load_fields, missing_message
from model.vendor.ai4cyber.constants import ALL_NEGATIVE_MISSING_COLUMNS, MISSING_SENTINEL_COLUMNS

#: Header names (normalised) of the protected attributes and their common synonyms (OOS07).
PROTECTED_HEADERS = frozenset({
    "customer_age", "age", "income", "annual_income", "salary", "employment_status", "employment",
    "occupation", "job",
})
#: BAF columns that exist in the data but are not model inputs.
NOT_INPUT_HEADERS = frozenset({"fraud_bool", "month", "device_fraud_count"})

NOTES = {
    "protected": "Protected attribute: never collected or used as a reason.",
    "not_a_model_input": "Not a model input: the model does not use this column.",
    "unknown": "Not one of the 26 model fields.",
}
DUPLICATE_NOTE = "Repeats a column already read for the same model field; the first one is used."

#: Cell text read as "not recorded".
BLANKS = frozenset({"", "null", "none", "na", "n/a", "nan"})
TRUE_TEXT = frozenset({"1", "1.0", "true", "yes", "y"})
FALSE_TEXT = frozenset({"0", "0.0", "false", "no", "n"})
#: A "name: value" or "name = value" line, optionally a list item.
KV_LINE = re.compile(r"^\s*(?:[-*•]\s*)?([A-Za-z][\w ()./%-]{0,80}?)\s*[:=]\s*(.*?)\s*$")


@dataclass
class Record:
    """One valid application: its row number within its table, its location and the 26 coerced fields."""

    row: int
    where: str
    application: dict[str, Any]


@dataclass
class InvalidRow:
    """A record that broke a field rule; ``errors`` holds ``{field, msg}`` and never the value."""

    row: int
    where: str
    errors: list[dict[str, str]]


@dataclass
class RecordSet:
    """Everything ``extract_records`` found in one file."""

    records: list[Record] = field(default_factory=list)
    invalid: list[InvalidRow] = field(default_factory=list)
    ignored: dict[str, dict[str, str]] = field(default_factory=dict)
    #: True when at least one table or key-value block maps to the model fields.
    has_sources: bool = False
    #: True when more than ``MAX_ROWS`` valid records were present; only the first ones were kept.
    truncated: bool = False
    #: All ``name: value`` lines in the text, and the characters of those used as records.
    key_value_lines: int = 0
    key_value_chars: int = 0

    @property
    def found(self) -> int:
        """Records read: valid plus invalid."""
        return len(self.records) + len(self.invalid)


def normalise(name: Any) -> str:
    """Lower-case a header and turn every run of non-alphanumeric characters into one underscore."""
    return re.sub(r"[^a-z0-9]+", "_", str(name or "").lower()).strip("_")


def display_name(name: Any) -> str:
    """A safe header for the response: control characters removed, spaces collapsed, at most 60 characters."""
    text = re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f]", " ", str(name or ""))).strip()
    return (text[:57] + "...") if len(text) > 60 else (text or "(no header)")


@lru_cache(maxsize=1)
def header_index() -> dict[str, str]:
    """Normalised field name or schema label -> field name, for the 26 model fields."""
    index: dict[str, str] = {}
    for name, spec in load_fields().items():
        index[normalise(name)] = name
        index.setdefault(normalise(spec["label"]), name)
    return index


def classify_header(name: Any) -> tuple[str, str | None]:
    """Return ``("field", field_name)``, ``("protected", None)``, ``("not_a_model_input", None)`` or ``("unknown", None)``."""
    key = normalise(name)
    if key in header_index():
        return "field", header_index()[key]
    if key in PROTECTED_HEADERS:
        return "protected", None
    if key in NOT_INPUT_HEADERS:
        return "not_a_model_input", None
    return "unknown", None


#: A number written with a decimal comma, as Vietnamese and European Excel exports write "0,5".
DECIMAL_COMMA = re.compile(r"-?(\d+),(\d+)")


def _number(raw: Any) -> Any:
    """Parse numeric text; booleans and unparsable text are returned unchanged for ``check_field`` to refuse."""
    if isinstance(raw, str):
        text = raw.replace(" ", "")
        match = DECIMAL_COMMA.fullmatch(text)
        # "1,200" may be a thousands separator, so three digits after the comma only count as decimals after a 0.
        if match and (len(match[2]) != 3 or match[1] == "0"):
            text = text.replace(",", ".")
        try:
            return float(text)
        except ValueError:
            return raw
    return raw


def coerce(name: str, raw: Any) -> Any:
    """Convert one parsed cell to the type ``check_field`` expects for field ``name``.

    A value that cannot be converted is returned as it is, so validation refuses it with the field's message.
    """
    spec = load_fields()[name]
    kind = spec["kind"]
    if raw is None or (isinstance(raw, str) and raw.strip().lower() in BLANKS):
        return None
    if kind == "category":
        text = str(raw).strip().lower()
        for option in spec["options"]:
            if text in (str(option["value"]).lower(), str(option["label"]).lower()):
                return option["value"]
        return str(raw)
    if kind == "binary":
        if isinstance(raw, bool):
            return int(raw)
        text = str(raw).strip().lower()
        if text in TRUE_TEXT:
            return 1
        if text in FALSE_TEXT:
            return 0
        return _number(raw)
    value = _number(raw)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return value
    # The A2 cleaning rules: -1 means "not recorded" for the sentinel columns, and every negative
    # intended_balcon_amount means the same.
    if name in MISSING_SENTINEL_COLUMNS and value == -1:
        return None
    if name in ALL_NEGATIVE_MISSING_COLUMNS and value < 0:
        return None
    if kind == "int" and float(value).is_integer():
        return int(value)
    return float(value)


class _Collector:
    """Accumulates records, invalid rows and ignored columns while the file is walked."""

    def __init__(self) -> None:
        """Start with an empty ``RecordSet``."""
        self.result = RecordSet()

    def ignore(self, header: Any, reason: str, note: str | None = None) -> None:
        """Note an ignored column once per display name."""
        shown = display_name(header)
        self.result.ignored.setdefault(shown, {"name": shown, "reason": reason, "note": note or NOTES[reason]})

    def mapping(self, headers: list[Any]) -> dict[int, str]:
        """Column index -> model field for one header row; ignored columns are recorded as a side effect."""
        columns: dict[int, str] = {}
        for index, header in enumerate(headers):
            kind, name = classify_header(header)
            if kind == "field" and name not in columns.values():
                columns[index] = name
            elif kind == "field":
                self.ignore(header, "unknown", DUPLICATE_NOTE)
            elif kind == "protected" or normalise(header):
                self.ignore(header, kind)
        return columns

    def add(self, cells: dict[str, Any], row: int, where: str) -> bool:
        """Validate one record; return False once ``MAX_ROWS`` valid records are held (stop reading)."""
        result = self.result
        if len(result.records) >= MAX_ROWS:
            result.truncated = True
            return False
        fields = load_fields()
        application: dict[str, Any] = {}
        errors: list[dict[str, str]] = []
        for name in RAW_FIELDS:
            spec = fields[name]
            if name not in cells:
                if spec["nullable"]:
                    application[name] = None
                else:
                    errors.append({"field": name, "msg": missing_message(name)})
                continue
            value = coerce(name, cells[name])
            problem = check_field(spec, value)
            if problem:
                errors.append({"field": name, "msg": problem[1]})
            application[name] = value
        if errors:
            result.invalid.append(InvalidRow(row, where, errors))
        else:
            result.records.append(Record(row, where, application))
        return True


def _table_records(collector: _Collector, table: Table) -> bool:
    """Read one table if it maps to the model fields; return False when the row limit stops reading."""
    probe = [classify_header(header)[0] for header in table.headers]
    if probe.count("field") < MIN_MAPPED_FIELDS:
        return True
    collector.result.has_sources = True
    columns = collector.mapping(table.headers)
    for number, (row, where) in enumerate(zip(table.rows, table.row_where), start=1):
        cells = {name: row[index] if index < len(row) else None for index, name in columns.items()}
        if not collector.add(cells, number, where):
            return False
    return True


def _kv_groups(blocks: list[Block]) -> Iterator[tuple[list[tuple[str, str]], str, int]]:
    """Yield runs of consecutive ``name: value`` lines: ``(pairs, first location, characters)``.

    A blank block (paragraph break), a blank line or any other line ends a run.
    """
    pairs: list[tuple[str, str]] = []
    first, chars = "", 0
    for block in blocks:
        for line in block.text.splitlines() or [""]:
            match = KV_LINE.match(line) if line.strip() else None
            if match:
                if not pairs:
                    first = block.where
                pairs.append((match.group(1), match.group(2)))
                chars += len(line.strip())
                continue
            if pairs:
                yield pairs, first, chars
            pairs, chars = [], 0
    if pairs:
        yield pairs, first, chars


def extract_records(parsed: ParsedFile) -> RecordSet:
    """Find, coerce and validate every application record in a parsed file (at most ``MAX_ROWS`` valid ones)."""
    collector = _Collector()
    result = collector.result
    # all() stops at the first table where the row limit ends reading.
    reading = all(_table_records(collector, table) for table in parsed.tables)

    block_number = 0
    for pairs, first, chars in _kv_groups(parsed.blocks):
        result.key_value_lines += len(pairs)
        if [classify_header(key)[0] for key, _ in pairs].count("field") < MIN_MAPPED_FIELDS or not reading:
            continue
        result.has_sources = True
        block_number += 1
        result.key_value_chars += chars
        columns = collector.mapping([key for key, _ in pairs])
        cells = {name: pairs[index][1] for index, name in columns.items()}
        where = f"key-value block {block_number}" + (f" ({first})" if first else "")
        reading = collector.add(cells, block_number, where)
    return result


def table_text(parsed: ParsedFile) -> list[Block]:
    """Text cells of table columns that are neither model fields nor protected or non-input columns.

    Used by the signal rules, so a "notes" column is read while a protected column's cells never are.
    """
    out: list[Block] = []
    for table in parsed.tables:
        keep = [index for index, header in enumerate(table.headers) if classify_header(header)[0] == "unknown"]
        for row, where in zip(table.rows, table.row_where):
            for index in keep:
                value = row[index] if index < len(row) else None
                if isinstance(value, str) and value.strip():
                    out.append(Block(value, where))
    return out
