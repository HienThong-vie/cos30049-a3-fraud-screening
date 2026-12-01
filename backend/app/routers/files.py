"""File analysis endpoints: ``GET /api/files/formats`` and ``POST /api/files/analyze`` (task H12).

The analyst attaches one file in the assistant. The route reads the multipart form itself (rather than
through ``File()`` parameters) so it can refuse an oversized body from its ``Content-Length`` before parsing,
give the contract's own 422 types (``file_missing``, ``file_empty``, ...) and read at most ``MAX_BYTES + 1``
bytes of the file. The analysis runs in a worker thread with the model loaded at start-up.

Privacy (NFR004): the bytes live only in this request. Nothing is logged except the request line, nothing is
written to the prediction history, and the response holds no input values.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartParser

from app.schemas.errors import ErrorResponse, ValidationErrorResponse
from app.schemas.files import FileAnalysisResponse, FileFormatsResponse
from app.services import chat
from app.services.files import FileRejected, analyse_file, formats_payload
from app.services.files.limits import MAX_BYTES, MAX_QUESTION_CHARS
from app.services.model_service import get_loaded_model
from model.bundle import SERVED_BUDGETS, LoadedModel
from model.validation import BUDGET_MESSAGE, DEFAULT_BUDGET

router = APIRouter(prefix="/api/files", tags=["files"])

# Starlette spools an uploaded part to a temporary file on disk past 1 MB. Raising the in-memory limit above
# the largest accepted file keeps every accepted upload in memory, so no file content touches the disk.
MultiPartParser.spool_max_size = MAX_BYTES + 1024 * 1024
#: Room for the multipart boundaries and the two small text fields on top of the file itself.
FORM_OVERHEAD = 64 * 1024

FILE_MISSING_MESSAGE = "file is required: attach one PDF, CSV, XLSX, DOCX, TXT, JSON or PPTX file"
QUESTION_LONG_MESSAGE = f"question must be at most {MAX_QUESTION_CHARS} characters"
LENGTH_REQUIRED_MESSAGE = "Send the file with a Content-Length header (a chunked upload is not accepted)."

#: OpenAPI description of the multipart body, since the route reads the form itself.
REQUEST_BODY: dict[str, Any] = {
    "required": True,
    "content": {
        "multipart/form-data": {
            "schema": {
                "type": "object",
                "required": ["file"],
                "properties": {
                    "file": {"type": "string", "format": "binary",
                             "description": "One PDF, CSV, XLSX, DOCX, TXT, JSON or PPTX file, at most 5 MB."},
                    "fpr_budget": {"type": "string", "enum": ["0.05", "0.01"], "default": "0.05",
                                   "description": "FPR budget whose review threshold labels the records."},
                    "question": {"type": "string", "maxLength": MAX_QUESTION_CHARS,
                                 "description": "Optional question from the analyst (1 to 500 characters)."},
                },
            }
        }
    },
}


def _invalid(field: str, msg: str, kind: str) -> RequestValidationError:
    """A 422 in FastAPI's shape for one multipart field."""
    return RequestValidationError([{"loc": ("body", field), "msg": msg, "type": kind}])


def _budget(raw: Any) -> float:
    """Parse the ``fpr_budget`` form field (text); an absent or empty field means the 5% budget."""
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return DEFAULT_BUDGET
    try:
        value = float(str(raw).strip())
    except ValueError:
        raise _invalid("fpr_budget", BUDGET_MESSAGE, "literal_error") from None
    if value not in SERVED_BUDGETS:
        raise _invalid("fpr_budget", BUDGET_MESSAGE, "literal_error")
    return value


def _question(raw: Any) -> str | None:
    """Parse the optional ``question`` field; blank counts as not sent."""
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise _invalid("question", "question must be text", "string_type")
    text = raw.strip()
    if not text:
        return None
    if len(text) > MAX_QUESTION_CHARS:
        raise _invalid("question", QUESTION_LONG_MESSAGE, "string_too_long")
    return text


def _to_http(exc: FileRejected) -> Exception:
    """Map a ``FileRejected`` to the API error: 413/415 as ``{detail, code}``, the rest as a 422 on ``file``."""
    if exc.status in (413, 415):
        return HTTPException(status_code=exc.status, detail=exc.message)
    return _invalid("file", exc.message, exc.kind)


@router.get(
    "/formats",
    response_model=FileFormatsResponse,
    summary="Formats the assistant can read",
    description="Lists the seven supported file formats and the limits (size, rows, pages, slides), so the "
    "front end can check a file before uploading it.",
)
async def get_formats() -> FileFormatsResponse:
    """Return the supported formats and limits."""
    return FileFormatsResponse.model_validate(formats_payload())


@router.post(
    "/analyze",
    response_model=FileAnalysisResponse,
    summary="Analyse one uploaded file",
    description="Reads one file in memory, scores any application records it holds in one batch (at most "
    "1,000), explains the 50 highest model scores, finds fraud signals in the text with fixed rules and "
    "returns review steps from a fixed playbook and a short summary. Nothing is stored or logged and no "
    "History entry is made. The app never approves, rejects or blocks.",
    openapi_extra={"requestBody": REQUEST_BODY},
    responses={
        411: {"model": ErrorResponse, "description": "No Content-Length header, as in a chunked upload "
              "(LENGTH_REQUIRED)."},
        413: {"model": ErrorResponse, "description": "The file is larger than 5 MB (FILE_TOO_LARGE)."},
        415: {"model": ErrorResponse, "description": "Unsupported extension, or content that does not match it "
              "(UNSUPPORTED_FILE_TYPE)."},
        422: {"model": ValidationErrorResponse, "description": "No file, an empty, damaged, encrypted, "
              "macro-enabled or too complex file, or a bad fpr_budget or question."},
        503: {"model": ErrorResponse, "description": "The scoring model is not loaded (MODEL_UNAVAILABLE)."},
        500: {"model": ErrorResponse, "description": "Unexpected error (INTERNAL_ERROR)."},
    },
)
async def analyze_file(request: Request, model: LoadedModel = Depends(get_loaded_model)) -> FileAnalysisResponse:
    """Validate the multipart form, read the file and run the analysis pipeline in a worker thread.

    Args:
        request: The multipart request; ``app.state`` gives the settings and the FraudLM backend.
        model: The champion loaded once at start-up (503 when it is not loaded).

    Returns:
        The analysis; it holds no input values.
    """
    # Why a length is required: a chunked body has no Content-Length, so its size is only known while it is
    # parsed, and Starlette would spool a part larger than spool_max_size to disk (NFR004). Browsers always
    # send the length with a FormData upload.
    length = request.headers.get("content-length")
    if not (length and length.isdigit()):
        raise HTTPException(status_code=411, detail=LENGTH_REQUIRED_MESSAGE)
    # Refuse an obviously oversized body before parsing it, so its bytes are never buffered.
    if int(length) > MAX_BYTES + FORM_OVERHEAD:
        raise HTTPException(status_code=413, detail=f"The file is larger than {MAX_BYTES // (1024 * 1024)} MB.")

    async with request.form(max_files=1, max_fields=10) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise _invalid("file", FILE_MISSING_MESSAGE, "file_missing")
        fpr_budget = _budget(form.get("fpr_budget"))
        question = _question(form.get("question"))
        # One byte past the limit is enough to know the file is too large.
        data = await upload.read(MAX_BYTES + 1)
        filename = upload.filename or ""

    state = request.app.state
    backend, status = chat.current_backend(state)
    try:
        result = await run_in_threadpool(
            analyse_file,
            data,
            filename,
            fpr_budget,
            model,
            question=question,
            fraudlm_enabled=state.settings.fraudlm_enabled,
            backend=backend,
            backend_status=status,
        )
    except FileRejected as exc:
        raise _to_http(exc) from None
    finally:
        # Drop the only reference to the file's bytes as soon as the analysis is done.
        del data
    return FileAnalysisResponse.model_validate(result)
