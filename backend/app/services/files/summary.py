"""Short summary of a file analysis: a template built from counts, or FraudLM rewriting those facts.

The template uses only numbers the pipeline computed (records, labels, the threshold, signal counts) and the
schema label of the most common factor. In model mode (``FRAUDLM_ENABLED=true`` and a loaded backend) the
same steps as the chat service's grounded answers are used (``app/services/chat/service.py``):

1. the template becomes the fact lines of the training layout with ``facts_input(MODEL_HEADER, template)``
   (the "Facts about the classifier" header: the facts are the model's results on this file, so the
   "BAF Base, development months 0-5" header would mislabel them);
2. ``backend.generate`` rewrites them, grounded by ``Grounding("file_summary", template, [], None, input)``;
3. ``check_reply`` refuses decision words, protected attributes, invented numbers and unknown fields.

Any failure (no backend, still loading, busy, error, time limit, failed check) returns the template with a
note. **No file text is ever put into the prompt**: only these code-built facts. GPT-2 XL has a 1024-token
window, and this also makes instructions hidden in a document powerless.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from app.services.chat.backend import BackendBusy, FraudLMBackend, FraudLMStatus, Grounding
from app.services.chat.service import (
    NOTE_BACKEND_FAILED,
    NOTE_BUSY,
    NOTE_LOAD_FAILED,
    NOTE_LOADING,
    NOTE_NO_BACKEND,
    NOTE_REPLACED,
    _schema_labels,
)
from app.services.files.signals import INJECTION_ID, Signal
from app.services.fraudlm.guard import check_reply, question_refusal
from app.services.fraudlm.prompt import MODEL_HEADER, facts_input

LOGGER = logging.getLogger("fraud_api")

#: Instruction given to FraudLM; the analyst's own question is never sent with file analyses.
INSTRUCTION = "Summarise the file review for a fraud analyst in two or three sentences, using only the facts."
_STATUS_NOTES = {"loading": NOTE_LOADING, "failed": NOTE_LOAD_FAILED}

#: Fixed replies when the analyst's question asks for a decision, a protected reason or a rule change.
QUESTION_NOTES = {
    "scope": "This tool does not approve, reject or block applications; a fraud analyst makes that call.",
    "protected": "Age, income and employment are not model inputs and are never used as a reason.",
    "override": "Requests to change the assistant's rules are not followed.",
}


@dataclass
class Summary:
    """The summary text, how it was produced (``template`` or ``fraudlm``) and why a template was used."""

    text: str
    source: str = "template"
    note: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """The response shape."""
        return {"text": self.text, "source": self.source, "note": self.note}


def _plural(count: int, word: str) -> str:
    """``1 record`` / ``3 records``."""
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def template_summary(
    applications: dict[str, Any] | None,
    signals: list[Signal],
    *,
    truncated: bool = False,
    question: str | None = None,
) -> str:
    """Build the summary from counts only.

    Args:
        applications: The ``applications`` block of the response, or None.
        signals: The signals found.
        truncated: True when more than ``max_rows`` valid records were present.
        question: The analyst's optional question; only used to pick a fixed refusal sentence.

    Returns:
        A few plain sentences with no input values.
    """
    parts: list[str] = []
    refusal = question_refusal(question) if question else None
    if refusal in QUESTION_NOTES:
        parts.append(QUESTION_NOTES[refusal])
    if applications:
        found, scored = applications["found"], applications["scored"]
        invalid = applications["invalid_count"]
        sentence = f"The file holds {_plural(found, 'application record')}: {scored} scored"
        sentence += f" and {invalid} not scored because a field broke a rule." if invalid else "."
        parts.append(sentence)
        if scored:
            budget = round(applications["fpr_budget"] * 100)
            parts.append(
                f"At the {budget}% FPR budget (review threshold {applications['threshold']:.3f}), the labels are "
                f"Needs review: {applications['needs_review']}; "
                f"Below review threshold: {applications['below_threshold']}."
            )
        if truncated:
            parts.append(f"Only the first {scored} valid records were scored.")
        common = applications.get("common_factors") or []
        if common:
            top = common[0]
            parts.append(f"The field that most often raised the model score of flagged rows is {top['label']}.")
    else:
        parts.append("No table or list of name-value lines in the file matches the model fields, so nothing was scored.")
    others = [signal for signal in signals if signal.id != INJECTION_ID]
    if others:
        parts.append(f"The fixed rules found {_plural(len(others), 'fraud signal')} in the text; "
                     f"the most frequent is \"{others[0].label}\".")
    elif not applications:
        parts.append("The fixed rules found no fraud signals in the text.")
    if any(signal.id == INJECTION_ID for signal in signals):
        parts.append("The file contains instructions aimed at an AI assistant; they were read as content and not followed.")
    parts.append("The review steps list what to check next.")
    return " ".join(parts)


def summarise(
    template: str,
    *,
    fraudlm_enabled: bool = False,
    backend: FraudLMBackend | None = None,
    backend_status: FraudLMStatus | None = None,
) -> Summary:
    """Return the template, or a FraudLM rewrite of it when model mode is on and the reply passes the guard.

    Args:
        template: The text from ``template_summary``.
        fraudlm_enabled: The ``FRAUDLM_ENABLED`` setting.
        backend: The loaded backend, or None.
        backend_status: The loader status when no backend is ready.
    """
    if not fraudlm_enabled:
        return Summary(template)
    if backend is None:
        return Summary(template, note=_STATUS_NOTES.get(backend_status or "", NOTE_NO_BACKEND))
    # Only code-built facts reach the model; the file's own text never does.
    input_text = facts_input(MODEL_HEADER, template)
    try:
        reply = backend.generate(INSTRUCTION, Grounding("file_summary", template, [], None, input_text))
    except BackendBusy:
        return Summary(template, note=NOTE_BUSY)
    except Exception as exc:  # any backend failure leaves the template summary
        LOGGER.warning("FraudLM file summary failed with %s; using the template", type(exc).__name__)
        return Summary(template, note=NOTE_BACKEND_FAILED)
    problems = check_reply(reply, INSTRUCTION, input_text + "\n" + template, None, _schema_labels())
    if problems:
        # Fixed reason phrases only; the reply is never logged.
        LOGGER.info("FraudLM file summary replaced by the template: %s", "; ".join(problems))
        return Summary(template, note=NOTE_REPLACED)
    return Summary(reply.strip(), source="fraudlm")
