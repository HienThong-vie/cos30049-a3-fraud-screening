"""Error types and global exception handlers.

Every error the API returns is either FastAPI's own 422 shape (``{detail:[{loc,msg,type}]}``) or the
safe ``{detail, code}`` shape. Handlers never include stack traces, file paths or request values.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

LOGGER = logging.getLogger("fraud_api")

# Codes and safe messages for errors the framework raises itself (unknown route, wrong method).
_CODES = {400: "BAD_REQUEST", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 409: "CONFLICT"}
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

    RequestValidationError is deliberately left to FastAPI so 422 keeps its standard shape.

    Args:
        app: The application to configure.
    """
    app.add_exception_handler(ModelUnavailableError, model_unavailable_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(Exception, unexpected_error_handler)
