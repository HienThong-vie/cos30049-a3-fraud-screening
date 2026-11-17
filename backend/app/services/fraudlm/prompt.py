"""Prompt layout the FraudLM adapter was trained on, and the mapping of A3 results into it.

Source: ``utils/prompt.py`` and the fact headers of ``preprocess_data/facts.py`` in the team's FraudLM v2
repo (``KennyDao1324/fraudlm-v2-5060``, branch ``pc-rtx5060``). The Alpaca layout follows Taori et al.
(2023) as used in Raschka, S. (2024) *Build a Large Language Model (From Scratch)*, Manning; that code
repo is licensed Apache-2.0 (the licence text is in ``LICENSE-APACHE-2.0.txt`` in this folder).
``HEADER``, ``SYSTEM_RULES``, ``format_prompt``, the plain-language feature names and the direction phrase are copied unchanged, because the adapter only works well when the
prompt matches its training text byte for byte.

A3 additions: ``case_input`` turns a ``/api/predict`` result summary (no form values, NFR004) into the
training "score context" block, and ``facts_input`` turns the template answer into "fact lines" for
dataset and model questions. Neither imports a deep-learning library.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

HEADER = (
    "Below is an instruction that describes a task. "
    "Write a response that appropriately completes the request."
)

# Policy line placed at the top of every grounded input during training (OOS03 and OOS07).
SYSTEM_RULES = (
    "Rules: you support a fraud analyst and never approve, reject or block an application; "
    "use only the facts given here; do not cite age, income or employment as a reason."
)

#: Headers of the two kinds of fact block in the training data.
FACT_HEADER = "Facts (BAF Base, development months 0-5):"
MODEL_HEADER = "Facts about the classifier:"

#: Training phrase that says what "raises" and "lowers" are measured against.
DIRECTION_BASIS = "compared with a typical application"

#: Plain-language names of the 26 model inputs, as in training. Protected attributes are absent on purpose.
FEATURE_LABELS: dict[str, str] = {
    "name_email_similarity": "name-email similarity",
    "prev_address_months_count": "months at previous address",
    "current_address_months_count": "months at current address",
    "days_since_request": "days since request",
    "intended_balcon_amount": "intended initial transfer amount",
    "payment_type": "payment plan type",
    "zip_count_4w": "applications from the same ZIP code over 4 weeks",
    "velocity_6h": "application velocity over 6 hours",
    "velocity_24h": "application velocity over 24 hours",
    "velocity_4w": "application velocity over 4 weeks",
    "bank_branch_count_8w": "applications at the same bank branch over 8 weeks",
    "date_of_birth_distinct_emails_4w": "distinct emails sharing the same date of birth over 4 weeks",
    "credit_risk_score": "credit risk score",
    "email_is_free": "free email domain",
    "housing_status": "housing status",
    "phone_home_valid": "home phone valid",
    "phone_mobile_valid": "mobile phone valid",
    "bank_months_count": "months with a previous bank account",
    "has_other_cards": "other cards held",
    "proposed_credit_limit": "proposed credit limit",
    "foreign_request": "foreign request",
    "source": "application channel",
    "session_length_in_minutes": "session length in minutes",
    "device_os": "device operating system",
    "keep_alive_session": "keep-alive session",
    "device_distinct_emails_8w": "distinct emails on the device over 8 weeks",
}

#: Factors put in the prompt. Training contexts listed three, so more would move the input off-distribution.
PROMPT_FACTORS = 3

# A sentence ends at ". ", "! " or "? " followed by a capital letter or a quote; decimals never match.
_SENTENCE_END = re.compile(r"(?<=[.!?])\s+(?=[A-Z\"])")


def format_prompt(instruction: str, input: str = "") -> str:  # noqa: A002 - name kept from the source
    """Return the Alpaca prompt; it ends with '### Response:' and a newline so generation continues there.

    Args:
        instruction: The analyst's question.
        input: The grounding block; the whole '### Input:' section is left out when it is empty.

    Returns:
        The prompt text exactly as in training.
    """
    instruction = instruction.strip()
    input = (input or "").strip()
    parts = [HEADER, "", "### Instruction:", instruction]
    if input:
        parts += ["", "### Input:", input]
    parts += ["", "### Response:", ""]
    return "\n".join(parts)


def _score_strings(score: float, threshold: float) -> tuple[str, str]:
    """Format score and threshold to 4 decimals (training layout), adding decimals only if they would tie.

    Why: a score just under the threshold must never print equal to it while the result says otherwise.
    """
    for places in (4, 6, 9, 12):
        a, b = f"{score:.{places}f}", f"{threshold:.{places}f}"
        if a != b or score == threshold:
            return a, b
    return f"{score:.12f}", f"{threshold:.12f}"


def is_flagged(context: Mapping[str, Any]) -> bool:
    """Return True when the case's label is "Needs review" (the score is at or above the threshold)."""
    return context.get("label") == "Needs review"


def prompt_factors(context: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    """Return the factors that go into the prompt: the strongest ``PROMPT_FACTORS`` of the case."""
    return list(context.get("factors") or [])[:PROMPT_FACTORS]


def case_input(context: Mapping[str, Any]) -> str:
    """Build the training "score context" block from an A3 result summary.

    Factor values are not part of the chat context (NFR004), so each factor line names the field and its
    direction only; the rest of the layout is the training one.

    Args:
        context: score, threshold, fpr_budget, label and factors of one ``/api/predict`` result.

    Returns:
        The '### Input:' text.
    """
    score, threshold = _score_strings(float(context["score"]), float(context["threshold"]))
    budget = f"{round(float(context['fpr_budget']) * 100):d}%"
    lines = [
        SYSTEM_RULES,
        f"Model score: {score}",
        f"Review threshold: {threshold} (set for a {budget} false-positive rate)",
        f"Result: {'flagged for review' if is_flagged(context) else 'not flagged'}",
        "Main factors:",
    ]
    for factor in prompt_factors(context):
        verb = "raises" if factor["direction"] == "increases" else "lowers"
        lines.append(f"- {FEATURE_LABELS[factor['field']]} ({verb} the model score {DIRECTION_BASIS})")
    return "\n".join(lines)


def facts_input(header: str, template_reply: str) -> str:
    """Turn a template answer into the training "fact lines" block (one sentence per line).

    Args:
        header: ``FACT_HEADER`` for dataset questions or ``MODEL_HEADER`` for model questions.
        template_reply: The template answer, whose numbers all come from served files.

    Returns:
        The '### Input:' text.
    """
    lines = [part.strip() for part in _SENTENCE_END.split(template_reply) if part.strip()]
    return "\n".join([SYSTEM_RULES, header] + [f"- {line}" for line in lines])


#: Intents answered from the case block when a result is on screen.
CASE_INTENTS = frozenset({"score", "factors", "threshold"})
#: Intents answered from fact lines, with the header that matches their source.
FACT_INTENTS = {"trend": FACT_HEADER, "performance": MODEL_HEADER, "threshold": MODEL_HEADER}


def build_input(intent: str, template_reply: str, context: Mapping[str, Any] | None) -> str | None:
    """Choose the grounding block for a question, or None when there is nothing to ground it on.

    Args:
        intent: The chat intent.
        template_reply: The template answer for the question.
        context: The case summary, or None.

    Returns:
        The '### Input:' text, or None when the model should not be asked (for example a question
        about "this case" with no case on screen).
    """
    if context and intent in CASE_INTENTS:
        return case_input(context)
    if intent in FACT_INTENTS:
        return facts_input(FACT_INTENTS[intent], template_reply)
    return None
