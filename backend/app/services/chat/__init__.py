"""Analyst chat behind ``POST /api/chat``: template answers, or the optional FraudLM model when it is loaded.

``answer`` is the entry point; ``FraudLMBackend`` is the interface a language-model backend must meet.
"""

from app.services.chat.backend import FraudLMBackend, Grounding, current_backend, load_backend
from app.services.chat.service import ChatAnswer, answer
from app.services.chat.templates import DISCLAIMER

__all__ = ["ChatAnswer", "DISCLAIMER", "FraudLMBackend", "Grounding", "answer", "current_backend", "load_backend"]
