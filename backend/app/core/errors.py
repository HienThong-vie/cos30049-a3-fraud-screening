"""Error types and global exception handlers.

Every error the API returns is either FastAPI's own 422 shape (``{detail:[{loc,msg,type}]}``) or the
safe ``{detail, code}`` shape. Handlers never include stack traces, file paths or request values.
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from model.validation import (
    APPLICATION_MISSING_MESSAGE,
    APPLICATION_TYPE_MESSAGE,
    BODY_MISSING_MESSAGE,
    BODY_TYPE_MESSAGE,
    extra_message,
    missing_message,
    request_extra_message,
)

LOGGER = logging.getLogger("fraud_api")

# Codes and safe messages for errors the framework raises itself (unknown route, wrong method).
_CODES = {
    400: "BAD_REQUEST",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    # File analysis (H12): an upload without a length, over the size limit, or of a type it cannot read.
    411: "LENGTH_REQUIRED",
    413: "FILE_TOO_LARGE",
    415: "UNSUPPORTED_FILE_TYPE",
}
_MESSAGES = {404: "Resource not found.", 405: "Method not allowed for this path."}


class ModelUnavailableError(Exception):
    """Raised when an endpoint needs the scoring model and it is not loaded."""


def error_body(detail: str, code: str) -> dict[str, str]:
    """Build the ``{detail, code}`` error body.

    Args:
        detail: Safe human-readable message.
        code: Stable machine-readable code.

    Returns:
        The body as a dict.
    """
    return {"detail": detail, "code": code}


async def model_unavailable_handler(request: Request, exc: ModelUnavailableError) -> JSONResponse:
    """Answer 503 ``MODEL_UNAVAILABLE`` when the model is not loaded.

    Args:
        request: The failing request.
        exc: The raised error.

    Returns:
        A 503 JSON response.
    """
    return JSONResponse(
        status_code=503,
        content=error_body("The scoring model is not available. Try again later.", "MODEL_UNAVAILABLE"),
    )


CHAT_PATH = "/api/chat"
CHAT_FIELDS = "message, prediction_id and context"
CONTEXT_FIELDS = "score, threshold, fpr_budget, label and factors"


def _chat_message(where: tuple, kind: str, msg: str) -> str:
    """Field-specific 422 text for ``POST /api/chat`` bodies.

    Unknown keys are named but their values are never repeated, and the text points out that form
    values do not belong in a chat request (NFR004).

    Args:
        where: Error location, e.g. ``("body", "context", "velocity_6h")``.
        kind: Pydantic error type.
        msg: The message Pydantic or a validator produced.

    Returns:
        The message to send.
    """
    if where == ("body",) and kind == "missing":
        return "Request body is required: send {message} and optionally prediction_id or context"
    if where == ("body",) and kind in ("model_type", "model_attributes_type"):
        return BODY_TYPE_MESSAGE
    if kind == "json_invalid":
        return "Request body is not valid JSON"
    if where == ("body", "message"):
        if kind == "missing":
            return "message is required: send the question as text"
        if kind == "string_type":
            return "message must be text"
        if kind == "string_too_long":
            return "message must be at most 500 characters"
        if kind == "string_too_short":
            return "message must contain a question (it is empty or only spaces)"
    if len(where) == 2 and where[0] == "body" and kind == "extra_forbidden":
        return f"{where[1]} is not a chat field: send {CHAT_FIELDS} only"
    if len(where) == 3 and where[:2] == ("body", "context") and kind == "extra_forbidden":
        return f"{where[2]} is not a context field: send {CONTEXT_FIELDS} only, never form values"
    if len(where) == 3 and where[:2] == ("body", "context") and kind == "missing":
        return f"context.{where[2]} is required: send the values returned by /api/predict"
    return msg


def _friendly_message(loc: tuple, kind: str, msg: str, path: str = "") -> str:
    """Replace Pydantic's stock text with a field-specific message where the stock text is vague.

    Field rule errors already carry the schema-based message from ``check_field``. Missing and extra
    keys never reach a field validator, so their messages are written here from the same helpers.

    Args:
        loc: Error location, e.g. ``("body", "application", "velocity_6h")``.
        kind: Pydantic error type.
        msg: The message Pydantic or a validator produced.
        path: Request path; chat bodies have their own field names and messages.

    Returns:
        The message to send.
    """
    where = tuple(loc)
    if path == CHAT_PATH:
        return _chat_message(where, kind, msg)
    if where == ("body",) and kind == "missing":
        return BODY_MISSING_MESSAGE
    if kind == "json_invalid":
        return "Request body is not valid JSON"
    if where[:2] == ("body", "application"):
        name = where[2] if len(where) > 2 else None
        if kind == "missing" and name:
            return missing_message(name)
        if kind == "extra_forbidden" and name:
            return extra_message(name)
        if len(where) == 2 and kind == "missing":
            return APPLICATION_MISSING_MESSAGE
        if len(where) == 2 and kind in ("model_type", "model_attributes_type"):
            return APPLICATION_TYPE_MESSAGE
    if len(where) == 2 and where[0] == "body" and kind == "extra_forbidden":
        return request_extra_message(str(where[1]))
    if where == ("body",) and kind in ("model_type", "model_attributes_type"):
        return BODY_TYPE_MESSAGE
    return msg


async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Answer 422 in FastAPI's ``{detail:[{loc,msg,type}]}`` shape with field-specific messages.

    FastAPI's default handler also returns each error's ``input`` and ``ctx``, which would echo the
    submitted application values back; only ``loc``, ``msg`` and ``type`` are kept (NFR004).

    Args:
        request: The failing request.
        exc: The validation error.

    Returns:
        A 422 JSON response.
    """
    detail: list[dict[str, Any]] = []
    for error in exc.errors():
        loc = tuple(error.get("loc", ()))
        kind = str(error.get("type", "value_error"))
        msg = _friendly_message(loc, kind, str(error.get("msg", "")), request.url.path)
        detail.append({"loc": list(loc), "msg": msg, "type": kind})
    return JSONResponse(status_code=422, content={"detail": detail})


async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """Turn framework and route HTTP errors into ``{detail, code}``.

    Args:
        request: The failing request.
        exc: The HTTP exception (raised by routes, or by the router for 404 and 405).

    Returns:
        A JSON response with the original status code and headers (such as ``Allow``).
    """
    # Unlisted 4xx statuses use the generic HTTP_ERROR rather than a misleading NOT_FOUND.
    code = _CODES.get(exc.status_code, "INTERNAL_ERROR" if exc.status_code >= 500 else "HTTP_ERROR")
    # Framework-raised 404/405 carry stock text; replace it. Text a route chose itself is kept.
    stock = exc.detail in ("Not Found", "Method Not Allowed")
    if isinstance(exc.detail, str) and not stock:
        detail = exc.detail
    else:
        detail = _MESSAGES.get(exc.status_code, "Request failed.")
    return JSONResponse(
        status_code=exc.status_code, content=error_body(detail, code), headers=getattr(exc, "headers", None)
    )


async def unexpected_error_handler(request: Request, exc: Exception) -> JSONResponse:
    """Answer 500 ``INTERNAL_ERROR`` with generic text for any unhandled exception.

    Args:
        request: The failing request.
        exc: The unhandled exception; only its type name is logged.

    Returns:
        A 500 JSON response.
    """
    # The type name helps debugging; the message could contain input values, so it is not logged.
    LOGGER.error("Unhandled %s on %s %s", type(exc).__name__, request.method, request.url.path)
    return JSONResponse(status_code=500, content=error_body("An internal error occurred.", "INTERNAL_ERROR"))


def register_exception_handlers(app: FastAPI) -> None:
    """Attach the global handlers to the app.

    The 422 handler keeps FastAPI's standard shape and only rewrites messages and drops echoed input.

    Args:
        app: The application to configure.
    """
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(ModelUnavailableError, model_unavailable_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(Exception, unexpected_error_handler)
