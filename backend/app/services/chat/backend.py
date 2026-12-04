"""Interface and loader for the optional FraudLM language-model backend (model mode).

Template mode (``FRAUDLM_ENABLED=false``, the default) never touches this loader's model path. When
model mode is on, ``BackendLoader.start`` loads the backend in a background thread so the API is ready
at once and ``/api/predict`` is never delayed; ``status`` reports "loading", then "ready" or "failed".
Nothing here imports a deep-learning library: the GPT-2 engine (``app.services.fraudlm.engine``) is
imported lazily inside the loader thread, so the API starts and its tests pass without PyTorch.
"""

from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol, runtime_checkable

from app.config import Settings

LOGGER = logging.getLogger("fraud_api")

FraudLMStatus = Literal["off", "loading", "ready", "failed"]


class BackendBusy(RuntimeError):
    """Raised when another question is being generated; one generation runs at a time."""


class GenerationTimeout(TimeoutError):
    """Raised when a generation passes the configured time limit."""


class GenerationCancelled(RuntimeError):
    """Raised when the client went away (``Grounding.cancel`` was set), so the answer is not needed."""


@dataclass(frozen=True)
class Grounding:
    """Facts a backend may use: the intent, the template answer, the case summary and the prompt input.

    ``input_text`` is the '### Input:' block built by ``app.services.fraudlm.prompt``; the reply is
    checked against it and the template answer, and any other number is treated as invented.
    """

    intent: str
    template_reply: str
    sources: list[str] = field(default_factory=list)
    context: dict[str, Any] | None = None
    input_text: str = ""
    # Set by the chat route when the client disconnects; a backend checks it between tokens and stops.
    cancel: threading.Event | None = field(default=None, compare=False, repr=False)


@runtime_checkable
class FraudLMBackend(Protocol):
    """Interface of a language-model backend for ``POST /api/chat``."""

    name: str

    def generate(self, question: str, grounding: Grounding) -> str:
        """Return a reply grounded on ``grounding``.

        Implementations enforce their own time limit, stop with ``GenerationCancelled`` once
        ``grounding.cancel`` is set, and raise when they cannot answer (the chat then uses the template).
        """
        ...


def _load_engine(settings: Settings) -> FraudLMBackend:
    """Import and build the GPT-2 engine; the import is here so PyTorch is only needed in model mode."""
    from app.services.fraudlm.engine import load_engine

    return load_engine(settings)


class BackendLoader:
    """Holds the FraudLM backend and its status ("off", "loading", then "ready" or "failed") for the app's life."""

    def __init__(self, factory: Callable[[Settings], FraudLMBackend] | None = None) -> None:
        """Create an idle loader; ``factory`` builds the backend (tests pass a fake one)."""
        self._factory = factory or _load_engine
        self.status: FraudLMStatus = "off"
        self.backend: FraudLMBackend | None = None
        self.load_seconds: float | None = None
        self._thread: threading.Thread | None = None

    def start(self, settings: Settings) -> None:
        """Begin loading in a daemon thread (so shutdown never hangs) when model mode is on."""
        if not settings.fraudlm_enabled:
            self.status = "off"
            return
        self.status = "loading"
        self._thread = threading.Thread(target=self._run, args=(settings,), name="fraudlm-loader", daemon=True)
        self._thread.start()

    def _run(self, settings: Settings) -> None:
        """Build the backend and record the outcome; any failure leaves the chat in template mode."""
        start = time.perf_counter()
        try:
            backend = self._factory(settings)
        except Exception as exc:  # a missing file, missing PyTorch or low memory must not stop the API
            self.load_seconds = time.perf_counter() - start
            self.status = "failed"
            LOGGER.warning("FraudLM failed to load (%s: %s); chat stays in template mode", type(exc).__name__, exc)
            return
        self.load_seconds = time.perf_counter() - start
        # The backend is published before the status, so a reader that sees "ready" always finds it.
        self.backend = backend
        self.status = "ready"
        LOGGER.info("FraudLM loaded in %.1f s", self.load_seconds)

    def wait(self, timeout: float | None = None) -> None:
        """Block until loading finishes (used by tests and the speed check)."""
        if self._thread is not None:
            self._thread.join(timeout)


def current_backend(state: Any) -> tuple[FraudLMBackend | None, FraudLMStatus]:
    """Return (backend or None, status) from ``app.state``; the status is "ready" exactly when a backend is returned.

    ``state.chat_backend`` (set directly by tests) wins; otherwise the start-up loader decides.
    """
    explicit = getattr(state, "chat_backend", None)
    if explicit is not None:
        return explicit, "ready"
    loader: BackendLoader | None = getattr(state, "fraudlm", None)
    if loader is None:
        return None, "off"
    if loader.backend is not None:
        return loader.backend, "ready"
    return None, loader.status


def load_backend(settings: Settings, factory: Callable[[Settings], FraudLMBackend] | None = None) -> BackendLoader:
    """Create a loader and start it; ``factory`` is an optional backend builder (tests)."""
    loader = BackendLoader(factory)
    loader.start(settings)
    return loader
