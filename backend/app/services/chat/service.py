"""Chat service: classify a question, build a grounded answer and apply the guards.

``answer(question, context)`` is the single entry point used by ``POST /api/chat``. In template mode
(``FRAUDLM_ENABLED=false``, the default) the reply comes from ``templates``. In model mode the question
first passes the A2 question guard; small talk, refusals, policy answers and questions with nothing to
ground them on stay templates. A question outside the tool's topics (``fallback``) that passes the guard
gets a general banking answer from the model, checked by ``check_general_reply`` and shown with a note
that it is not checked against the tool's data. Otherwise the FraudLM backend gets the question plus a grounding block in its
training layout (the case's model score, review threshold, budget, result and top factors, or the
template answer as fact lines). Its reply is used only when it passes ``check_reply``: no invented
number, no factor outside the grounding or with its direction reversed, the case's label, no protected
attribute, no decision wording and no "probability" for the score. Every failure (still loading, busy,
too slow, failed check) returns the template reply with ``mode="template"`` and a note; the chat never
returns 503.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

from app.services.chat import templates
from app.services.chat.backend import BackendBusy, FraudLMBackend, FraudLMStatus, GenerationCancelled, Grounding
from app.services.chat.intents import classify, feature_name_only
from app.services.fraudlm.guard import check_general_reply, check_reply, question_refusal
from app.services.fraudlm.prompt import build_input
from model.validation import load_fields

LOGGER = logging.getLogger("fraud_api")

#: Intents always answered from templates, even in model mode: small talk, refusals and fixed policy
#: text. Fairness is here because its answer must name age groups, which the protected-attribute check
#: rejects.
TEMPLATE_ONLY_INTENTS = frozenset({"smalltalk", "override", "protected", "scope", "privacy", "fairness"})
#: Questions outside the tool's topics; in model mode they get a general banking answer from FraudLM.
GENERAL_INTENT = "fallback"

NOTE_NO_BACKEND = "FraudLM is switched on but no language model is loaded, so this is a template answer."
NOTE_LOADING = "The language model is still loading, so this is a template answer."
NOTE_LOAD_FAILED = "The language model could not be loaded, so this is a template answer."
NOTE_BUSY = "The language model is answering another question, so this is a template answer."
NOTE_BACKEND_FAILED = "The language model could not answer in time, so this is a template answer."
#: Note on an answer whose client already disconnected; the route discards it, so nobody sees it.
NOTE_CANCELLED = "The question was cancelled, so this is a template answer."
#: Note on a general banking answer: shown with it, because nothing in it is checked against the tool's data.
NOTE_GENERAL = "General answer from the language model; it is not checked against this tool's data."
NOTE_REPLACED = "The language-model answer did not pass the safety checks, so the template answer is shown."

_STATUS_NOTES = {"loading": NOTE_LOADING, "failed": NOTE_LOAD_FAILED}


@dataclass
class ChatAnswer:
    """Result of ``answer``: the reply text, how it was produced and where its numbers came from."""

    answer: str
    mode: str
    intent: str
    sources: list[str] = field(default_factory=list)
    note: str | None = None


@lru_cache(maxsize=1)
def _schema_labels() -> dict[str, str]:
    """Return the form label of each of the 26 fields (cached; schema.json never changes while running)."""
    return {name: spec["label"] for name, spec in load_fields().items()}


def _grounding_text(grounding: Grounding) -> str:
    """Join everything a reply may quote: the prompt input and the template answer.

    The raw case values are left out on purpose: their dump holds the label text "Below review threshold",
    which would tie every number in it to the threshold. The input block and the template already carry
    the case's model score, threshold and factor contributions in readable form.
    """
    return grounding.input_text + "\n" + grounding.template_reply


def reply_problems(reply: str, question: str, grounding: Grounding) -> list[str]:
    """Return why a language-model reply may not be shown; an empty list means it passes.

    Args:
        reply: Text the backend produced.
        question: The analyst's question (numbers it contains may be repeated).
        grounding: The facts the backend was given.
    """
    return check_reply(reply, question, _grounding_text(grounding), grounding.context, _schema_labels())


def reply_is_safe(reply: str, grounding: Grounding, question: str = "") -> bool:
    """Return True when the reply passes every check in ``reply_problems``."""
    return not reply_problems(reply, question, grounding)


def answer(
    question: str,
    context: Mapping[str, Any] | None = None,
    *,
    fraudlm_enabled: bool = False,
    backend: FraudLMBackend | None = None,
    backend_status: FraudLMStatus | None = None,
    cancel: threading.Event | None = None,
) -> ChatAnswer:
    """Answer one analyst question.

    Args:
        question: The validated question (1 to 500 characters).
        context: Optional case summary (score, threshold, fpr_budget, label, factors). Never form values.
        fraudlm_enabled: The ``FRAUDLM_ENABLED`` setting.
        backend: The loaded FraudLM backend, or None.
        backend_status: The loader status when no backend is ready ("loading" or "failed"), for the note.
        cancel: Set by the route when the client disconnects, so the backend stops generating.

    Returns:
        A ``ChatAnswer`` with ``mode`` "template" or "fraudlm".
    """
    ctx = dict(context) if context else None
    intent = classify(question)
    if fraudlm_enabled and intent not in TEMPLATE_ONLY_INTENTS:
        # The A2 question guard catches decision, protected-attribute and override phrasings that the
        # keyword intents miss; such a question gets the matching refusal and never reaches the model.
        intent = question_refusal(question) or intent
    template = templates.build(intent, question, ctx)
    result = ChatAnswer(template.reply, "template", intent, template.sources)
    if not fraudlm_enabled:
        return result
    if backend is None:
        result.note = _STATUS_NOTES.get(backend_status or "", NOTE_NO_BACKEND)
        return result
    if intent in TEMPLATE_ONLY_INTENTS:
        return result
    # A question that only names a chart feature ("What is a credit card?") is general too; its trend
    # template stays the fallback if the model's answer is not used.
    general = intent == GENERAL_INTENT or (intent == "trend" and feature_name_only(question))
    if general:
        # A general banking question gets no input block, as in the A2 training data for such questions.
        input_text = ""
    else:
        input_text = build_input(intent, template.reply, ctx)
        if input_text is None:
            # Nothing to ground on (a case question with no case): the template already says what to do.
            return result

    grounding = Grounding(intent, template.reply, template.sources, ctx, input_text, cancel)
    try:
        reply = backend.generate(question, grounding)
    except BackendBusy:
        result.note = NOTE_BUSY
        return result
    except GenerationCancelled:
        result.note = NOTE_CANCELLED
        return result
    except Exception as exc:  # any backend failure must leave the chat usable
        # The engine's own messages hold no request text (time limit, prompt length, PyTorch errors); the
        # question is never passed to the logger, and the message is capped so a long one cannot flood logs.
        LOGGER.warning(
            "FraudLM backend failed with %s: %s; using the template answer", type(exc).__name__, str(exc)[:200]
        )
        result.note = NOTE_BACKEND_FAILED
        return result
    problems = check_general_reply(reply, question) if general else reply_problems(reply, question, grounding)
    if problems:
        # The reasons are fixed phrases, never the reply text, so nothing the analyst typed is logged.
        LOGGER.info("FraudLM reply replaced by the template: %s", "; ".join(problems))
        result.note = NOTE_REPLACED
        return result
    if general:
        return ChatAnswer(reply.strip(), "fraudlm", intent, [], NOTE_GENERAL)
    return ChatAnswer(reply.strip(), "fraudlm", intent, template.sources)
