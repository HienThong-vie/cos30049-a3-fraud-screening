"""Extension point for the optional FraudLM language-model backend (model mode).

Decision D12 builds the chat in template mode first; whether the GPT-2 XL FraudLM model runs is
decided at the 25/11 cut-off (task H06). This module defines only the interface a backend must meet
and the loader the app calls at start-up. No backend ships yet, so ``load_backend`` returns None and
the chat answers from templates. Nothing here imports a deep-learning library: a future backend module
is imported lazily inside ``load_backend``, so the API starts and its tests pass without one.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol, runtime_checkable

from app.config import Settings


@dataclass(frozen=True)
class Grounding:
    """Facts a backend may use: the intent, the template answer and the case summary.

    A backend's reply is checked against these facts; any number it adds is treated as invented.
    """

    intent: str
    template_reply: str
    sources: list[str] = field(default_factory=list)
    context: dict[str, Any] | None = None


@runtime_checkable
class FraudLMBackend(Protocol):
    """Interface of a language-model backend for ``POST /api/chat``."""

    name: str

    def generate(self, question: str, grounding: Grounding) -> str:
        """Return a reply to the question, grounded on ``grounding``.

        Implementations must enforce their own time limit and raise an exception when they cannot
        answer; the chat service then falls back to the template answer.
        """
        ...


def load_backend(settings: Settings) -> FraudLMBackend | None:
    """Load the FraudLM backend if it is switched on and available.

    Args:
        settings: Application settings; ``fraudlm_enabled`` turns model mode on.

    Returns:
        A backend, or None when model mode is off or no backend is installed (the current build).
    """
    if not settings.fraudlm_enabled:
        return None
    # H06 plugs the GPT-2 + LoRA backend in here, behind a lazy import, once the cut-off decision is made.
    return None
