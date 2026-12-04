"""Error body models used in ``responses=`` so ``/docs`` shows the real error shapes."""

from typing import Literal

from pydantic import BaseModel, Field

#: Every ``code`` value a ``{detail, code}`` error can carry.
ErrorCode = Literal["BAD_REQUEST", "CONFLICT", "HTTP_ERROR", "NOT_FOUND", "METHOD_NOT_ALLOWED", "MODEL_UNAVAILABLE", "CHAT_UNAVAILABLE",
                    "FILE_TOO_LARGE", "UNSUPPORTED_FILE_TYPE", "INTERNAL_ERROR"]


class ErrorResponse(BaseModel):
    """Body of 404, 405, 413, 415, 503 and 500 responses. Never holds a stack trace or a path."""

    detail: str = Field(description="Safe, human-readable message.")
    code: ErrorCode = Field(description="Stable machine-readable code.")


class ValidationIssue(BaseModel):
    """One problem in a 422 response, in FastAPI's shape."""

    loc: list[str | int] = Field(description="Where the problem is, e.g. ['body','application','velocity_6h'].")
    msg: str = Field(description="Field-specific message naming the field and the allowed values.")
    type: str = Field(description="Error type, e.g. 'less_than_equal'.")


class ValidationErrorResponse(BaseModel):
    """Body of a 422 response."""

    detail: list[ValidationIssue]
