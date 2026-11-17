"""Analyst chat behind ``POST /api/chat``: template answers now, an optional FraudLM backend later.

``answer`` is the entry point; ``FraudLMBackend`` is the interface a language-model backend must meet.
"""

from app.services.chat.backend import FraudLMBackend, Grounding, load_backend
from app.services.chat.service import ChatAnswer, answer
from app.services.chat.templates import DISCLAIMER

__all__ = ["ChatAnswer", "DISCLAIMER", "FraudLMBackend", "Grounding", "answer", "load_backend"]
