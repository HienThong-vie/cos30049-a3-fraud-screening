"""Response models for file analysis: ``GET /api/files/formats``, ``POST /api/files/analyze`` (H12) and ``POST /api/files/import`` (H13).

The request is ``multipart/form-data`` (``file``, ``fpr_budget``, ``question``), so it is read by the route
itself and documented there; these models describe the JSON responses. None of them has a field for an
input value: the response holds counts, scores, labels, field names and locations only (NFR004). The import
models are the one exception: they add each row's own values, returned only to the uploader (D23).
"""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.predict import Factor, ReviewLabel

FileFormatName = Literal["pdf", "csv", "xlsx", "docx", "txt", "json", "pptx"]


class FileFormat(BaseModel):
    """One supported format."""

    format: FileFormatName = Field(description="Format name used in responses.")
    extensions: list[str] = Field(description="Accepted file extensions, lower case with the dot.")
    label: str = Field(description="Name shown to the analyst, e.g. 'Excel'.")
    extracts: str = Field(description="What the parser reads from this format.")


class FileFormatsResponse(BaseModel):
    """Body of ``GET /api/files/formats``: the formats and the limits checked before upload."""

    formats: list[FileFormat]
    max_bytes: int = Field(description="Largest accepted file, in bytes (5 MB).")
    max_rows: int = Field(description="Most application records scored from one file.")
    max_pages: int = Field(description="Most PDF pages read.")
    max_slides: int = Field(description="Most PowerPoint slides read.")


class FileInfo(BaseModel):
    """The uploaded file as read."""

    name: str = Field(description="Base name of the file, without folders or control characters.")
    format: FileFormatName
    size_bytes: int
    pages: int | None = Field(None, description="PDF pages; null for other formats.")
    sheets: int | None = Field(None, description="Excel sheets; null for other formats.")
    slides: int | None = Field(None, description="PowerPoint slides; null for other formats.")
    title: str | None = Field(None, description="PDF document title, when set. The author is never read.")


class FileContent(BaseModel):
    """What kind of content the file holds."""

    kind: Literal["applications", "document", "mixed", "empty"] = Field(
        description="applications: records and little other text; document: text only; mixed: both; empty: nothing readable."
    )
    text_chars: int = Field(description="Characters of free text read (at most 200,000).")
    headings: list[str] = Field(description="Headings, slide titles, sheet names or top-level JSON keys (at most 20).")
    tables: int = Field(description="Tables found, including tables that are not application records.")
    formulas: int = Field(description="Formula cells (Excel only).")
    key_value_lines: int = Field(description="Lines of the form 'name: value' in the text.")


class FileRow(BaseModel):
    """One scored application record."""

    row: int = Field(description="Row number, 1-based within its table (or the key-value block number).")
    where: str = Field(description="Readable location, e.g. 'Sheet1, row 5' or 'applications[3]'.")
    score: float = Field(description="Model score (0 to 1, 12 decimals); not a probability.")
    label: ReviewLabel
    factors: list[Factor] = Field(description="Top 3 factors for the 50 highest-scoring rows; empty for the others.")


class FieldError(BaseModel):
    """One broken field rule; the value itself is never returned."""

    field: str = Field(description="Model field name.")
    msg: str = Field(description="The same message POST /api/predict gives for this rule.")


class InvalidRow(BaseModel):
    """A record that could not be scored."""

    row: int
    where: str
    errors: list[FieldError]


class CommonFactor(BaseModel):
    """A field among the top-3 'increases' factors of flagged rows, with how many such rows."""

    field: str
    label: str
    direction: Literal["increases"]
    rows: int


class FileApplications(BaseModel):
    """Scoring results for the application records found in the file."""

    found: int = Field(description="Records read: scored + invalid_count.")
    scored: int
    needs_review: int
    below_threshold: int
    fpr_budget: Literal[0.05, 0.01]
    threshold: float = Field(description="Review threshold for the budget (12 decimals).")
    rows: list[FileRow] = Field(description="Highest model score first; at most 200.")
    rows_truncated: bool = Field(description="True when more than 200 rows were scored.")
    invalid_count: int
    invalid_rows: list[InvalidRow] = Field(description="At most 20; invalid_count gives the total.")
    common_factors: list[CommonFactor] = Field(description="At most 5, most rows first.")


class IgnoredColumn(BaseModel):
    """A column (or protected mention) that was not used."""

    name: str
    reason: Literal["protected", "not_a_model_input", "unknown"]
    note: str


class FileSignal(BaseModel):
    """A fraud signal found by the fixed keyword rules."""

    id: str = Field(description="Stable slug, e.g. 'shared_device' or 'instructions_to_ai'.")
    label: str
    count: int = Field(description="Locations where the signal was found.")
    where: list[str] = Field(description="At most 5 locations.")
    related_fields: list[str] = Field(description="Model fields the signal relates to (may be empty).")


class ReviewStep(BaseModel):
    """One review step from the fixed playbook. Never an approve, reject or block action (OOS03)."""

    id: str
    text: str = Field(description="Imperative review action.")
    why: str = Field(description="Which factor or signal led to the step.")
    source: Literal["factor", "signal", "general"]


class FileSummary(BaseModel):
    """Short summary of the analysis."""

    text: str
    source: Literal["template", "fraudlm"]
    note: str | None = Field(None, description="Why a template was used while FraudLM is on.")


class FileAnalysisResponse(BaseModel):
    """Body of ``POST /api/files/analyze``."""

    id: str = Field(description="Random id, e.g. 'f_3f9a1c2b7d10'. Not stored anywhere.")
    analysed_at: str = Field(description="UTC time, ISO 8601.")
    file: FileInfo
    content: FileContent
    applications: FileApplications | None = Field(
        description="Null when no table or key-value block maps to the model fields."
    )
    ignored_columns: list[IgnoredColumn]
    signals: list[FileSignal]
    steps: list[ReviewStep] = Field(description="At most 8, in priority order.")
    summary: FileSummary
    notice: str
    disclaimer: str


class ImportRow(FileRow):
    """A scored row of an imported file, with its values."""

    application: dict[str, float | int | str | None] = Field(
        description="The row's 26 model fields as read from the file, for filling the form; returned only to the "
        "uploader, never stored."
    )


class ImportApplications(FileApplications):
    """Scoring results for an imported file, with each row's values."""

    rows: list[ImportRow] = Field(description="Highest model score first; at most 200.")


class FileImportResponse(BaseModel):
    """Body of ``POST /api/files/import``."""

    file: FileInfo
    applications: ImportApplications | None = Field(
        description="Null when no table or key-value block maps to the model fields."
    )
    truncated: bool = Field(description="True when reading stopped after 1,000 valid rows; later rows were not read.")
    ignored_columns: list[IgnoredColumn]
    notice: str
