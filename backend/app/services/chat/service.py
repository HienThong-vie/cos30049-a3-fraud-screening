"""Chat service: classify a question, build a grounded answer and apply the guards.

``answer(question, context)`` is the single entry point used by ``POST /api/chat``. In template mode
(``FRAUDLM_ENABLED=false``, the default) the reply comes from ``templates``. If FraudLM is switched on
but no backend is loaded, or the backend fails, the template reply is returned with ``mode="template"``
and a note (the documented fallback; the chat never returns 503). A backend reply is only used when it
passes the guards kept from A2: no invented numbers, no protected attribute named as a reason, and no
use of the word probability for the model score.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from app.services.chat import templates
from app.services.chat.backend import FraudLMBackend, Grounding
from app.services.chat.intents import PROTECTED_PATTERNS, classify, normalise

LOGGER = logging.getLogger("fraud_api")

#: Intents always answered from templates, even in model mode: they are refusals or fixed policy text.
TEMPLATE_ONLY_INTENTS = frozenset({"override", "protected", "scope", "privacy", "fallback"})

NOTE_NO_BACKEND = "FraudLM is switched on but no language model is loaded, so this is a template answer."
NOTE_BACKEND_FAILED = "The language model could not answer in time, so this is a template answer."
NOTE_REPLACED = "The language-model answer did not pass the safety checks, so the template answer is shown."

_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


@dataclass
class ChatAnswer:
    """Result of ``answer``: the reply text, how it was produced and where its numbers came from."""

    answer: str
    mode: str
    intent: str
    sources: list[str] = field(default_factory=list)
    note: str | None = None


def _numbers(text: str) -> set[str]:
    """Return the numbers written in a text, without thousands separators ('50,000' -> '50000')."""
    return {match.replace(",", "") for match in _NUMBER.findall(text)}


def reply_is_safe(reply: str, grounding: Grounding) -> bool:
    """Check a language-model reply against the A2 guards.

    Args:
        reply: Text the backend produced.
        grounding: The facts it was given.

    Returns:
        False if the reply is empty, adds a number not present in the template answer or the case
        context, names a protected attribute, or uses the word probability; True otherwise.
    """
    if not reply.strip():
        return False
    allowed = _numbers(grounding.template_reply)
    if grounding.context:
        allowed |= _numbers(" ".join(str(value) for value in grounding.context.values()))
    if _numbers(reply) - allowed:
        return False
    text = normalise(reply)
    if any(re.search(pattern, text) for pattern in PROTECTED_PATTERNS):
        return False
    return "probab" not in text


def answer(
    question: str,
    context: Mapping[str, Any] | None = None,
    *,
    fraudlm_enabled: bool = False,
    backend: FraudLMBackend | None = None,
) -> ChatAnswer:
    """Answer one analyst question.

    Args:
        question: The validated question (1 to 500 characters).
        context: Optional case summary (score, threshold, fpr_budget, label, factors). Never form values.
        fraudlm_enabled: The ``FRAUDLM_ENABLED`` setting.
        backend: The loaded FraudLM backend, or None.

    Returns:
        A ``ChatAnswer`` with ``mode`` "template" or "fraudlm".
    """
    ctx = dict(context) if context else None
    intent = classify(question)
    template = templates.build(intent, question, ctx)
    result = ChatAnswer(template.reply, "template", intent, template.sources)
    if not fraudlm_enabled:
        return result
    if backend is None:
        result.note = NOTE_NO_BACKEND
        return result
    if intent in TEMPLATE_ONLY_INTENTS:
        return result

    grounding = Grounding(intent, template.reply, template.sources, ctx)
    try:
        reply = backend.generate(question, grounding)
    except Exception as exc:  # any backend failure must leave the chat usable
        # Only the type is logged: the message could quote the question.
        LOGGER.warning("FraudLM backend failed with %s; using the template answer", type(exc).__name__)
        result.note = NOTE_BACKEND_FAILED
        return result
    if not reply_is_safe(reply, grounding):
        result.note = NOTE_REPLACED
        return result
    return ChatAnswer(reply.strip(), "fraudlm", intent, template.sources)
