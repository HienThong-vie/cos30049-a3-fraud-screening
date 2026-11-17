"""Chat endpoint: ``POST /api/chat`` (optional analyst helper, template answers by default).

The route validates the question and the optional case context, looks up a history entry when a
``prediction_id`` is sent, and passes both to ``app.services.chat.answer``. It never logs the request
body (NFR004) and never returns 503: when FraudLM is on but unavailable the answer falls back to
templates with a note.
"""

from typing import Any

from fastapi import APIRouter, HTTPException, Request

from app.schemas.chat import ChatRequest, ChatResponse
from app.schemas.errors import ErrorResponse, ValidationErrorResponse
from app.services import chat, history

router = APIRouter(prefix="/api", tags=["chat"])


def _context_from_request(body: ChatRequest) -> dict[str, Any] | None:
    """Return the case summary the answer should use.

    Args:
        body: The validated request.

    Returns:
        The sent context, the stored history summary for ``prediction_id``, or None.

    Raises:
        HTTPException: 404 when ``prediction_id`` is not in the history.
    """
    if body.context is not None:
        # The client's factor labels are dropped; templates use the schema labels instead.
        return body.context.model_dump(exclude={"factors": {"__all__": {"label"}}})
    if body.prediction_id is not None:
        entry = history.store.get(body.prediction_id)
        if entry is None:
            raise HTTPException(status_code=404, detail="Prediction not found.")
        return {key: entry[key] for key in ("score", "threshold", "fpr_budget", "label", "factors")}
    return None


@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="Ask the analyst helper",
    description="Answers questions about the model score, threshold, factors, dataset, performance, fairness, "
    "privacy and scope. Template answers built from the served model card and chart data unless the FraudLM "
    "model is loaded and its reply passes the fact check (source 'fraudlm'). Optional context is a /api/predict result summary; form values are rejected.",
    responses={
        404: {"model": ErrorResponse, "description": "prediction_id is not in the history (NOT_FOUND)."},
        422: {"model": ValidationErrorResponse, "description": "Empty or over-long message, unknown key or bad context."},
        500: {"model": ErrorResponse, "description": "Unexpected error (INTERNAL_ERROR)."},
    },
)
def post_chat(body: ChatRequest, request: Request) -> ChatResponse:
    """Answer one question.

    A plain ``def`` so FastAPI runs it in a worker thread; a FraudLM generation (up to the time limit)
    would otherwise block the event loop and every other request.

    Args:
        body: The validated question and optional context.
        request: Used to read the settings and backend held on ``app.state``.

    Returns:
        The reply, how it was produced, its sources and the decision-support disclaimer.
    """
    state = request.app.state
    backend, status = chat.current_backend(state)
    result = chat.answer(
        body.message,
        _context_from_request(body),
        fraudlm_enabled=state.settings.fraudlm_enabled,
        backend=backend,
        backend_status=status,
    )
    return ChatResponse(
        reply=result.answer,
        source=result.mode,
        intent=result.intent,
        sources=result.sources,
        note=result.note,
        disclaimer=chat.DISCLAIMER,
    )
