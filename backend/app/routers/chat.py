"""Chat endpoint: ``POST /api/chat`` (optional analyst helper, template answers by default).

The route validates the question and the optional case context, looks up a history entry when a
``prediction_id`` is sent, and passes both to ``app.services.chat.answer``. It never logs the request
body (NFR004) and never returns 503: when FraudLM is on but unavailable the answer falls back to
templates with a note. While a FraudLM answer is being generated, the route watches the connection; if
the client goes away (the analyst pressed Cancel), it signals the model to stop at the next token, so
the model is free for the next question at once.
"""

import asyncio
import contextlib
import threading
from typing import Any

from fastapi import APIRouter, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool

from app.schemas.chat import ChatRequest, ChatResponse
from app.schemas.errors import ErrorResponse, ValidationErrorResponse
from app.services import chat, history

router = APIRouter(prefix="/api", tags=["chat"])

#: Status of the empty response sent after a disconnect. Nobody receives it; it only marks the log line.
CLIENT_CLOSED_STATUS = 499


async def _watch_disconnect(request: Request, cancel: threading.Event) -> None:
    """Wait for the client's ``http.disconnect`` message and then set ``cancel``.

    Why a blocking wait and not ``request.is_disconnected()``: that check gives ``receive`` no time at all,
    and behind the request-logging middleware ``receive`` always needs a moment, so the check never sees
    the disconnect. The body is already read, so the only message still to come is the disconnect.
    """
    while True:
        message = await request.receive()
        if message["type"] == "http.disconnect":
            cancel.set()
            return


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
async def post_chat(body: ChatRequest, request: Request) -> ChatResponse | Response:
    """Answer one question, stopping the language model if the client disconnects.

    The answer is built in a worker thread (a FraudLM generation can take up to the time limit and would
    otherwise block the event loop), while a watcher task waits for the client to disconnect. On a
    disconnect it sets the cancel event, the engine stops at its next token and releases its lock, and an
    empty 499 response is returned, which the departed client never receives.

    Args:
        body: The validated question and optional context.
        request: Used to read the settings and backend held on ``app.state`` and to watch the connection.

    Returns:
        The reply, how it was produced, its sources and the decision-support disclaimer; or an empty 499
        response when the client has gone.
    """
    state = request.app.state
    backend, status = chat.current_backend(state)
    context = _context_from_request(body)  # raises the 404 before any work starts
    cancel = threading.Event()
    task = asyncio.ensure_future(
        run_in_threadpool(
            chat.answer,
            body.message,
            context,
            fraudlm_enabled=state.settings.fraudlm_enabled,
            backend=backend,
            backend_status=status,
            cancel=cancel,
        )
    )
    watcher = asyncio.ensure_future(_watch_disconnect(request, cancel))
    try:
        result = await task  # after a cancel this returns within one token, with the lock already released
    except BaseException:
        # Why: if this route is itself cancelled (for example at server shutdown) nobody awaits the
        # worker any more, so stop the generation instead of letting it run to its time limit.
        cancel.set()
        raise
    finally:
        watcher.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await watcher
    if cancel.is_set():
        return Response(status_code=CLIENT_CLOSED_STATUS)
    return ChatResponse(
        reply=result.answer,
        source=result.mode,
        intent=result.intent,
        sources=result.sources,
        note=result.note,
        disclaimer=chat.DISCLAIMER,
    )
