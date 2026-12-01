"""FastAPI entry point: builds the application and wires settings, middleware and routers.

Run locally from the ``backend`` folder with ``uvicorn app.main:app --reload``.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.core.logging import add_request_logging, configure_logging
from app.core.errors import register_exception_handlers
from app.routers import chat, files, health, model, predict, predictions, stats
from app.services import history
from app.services.chat import load_backend
from app.services.model_service import load_model_into_state


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Run start-up and shut-down work around the server's life.

    The champion model is loaded here exactly once, so no request pays the loading cost. A load
    failure leaves ``app.state.model`` as None and the API runs in degraded mode.

    Args:
        app: The application being started.

    Yields:
        Control back to FastAPI while the server is running.
    """
    load_model_into_state(app)
    # The history starts empty on every start (NFR004); it is exposed on app.state for inspection.
    history.store.clear()
    app.state.history = history.store
    # FraudLM (model mode) loads in a background thread so the API, and /api/predict, are ready at once.
    # chat_backend stays None: it is only an override for tests; the loader's status drives the chat.
    app.state.chat_backend = None
    app.state.fraudlm = load_backend(app.state.settings)
    yield


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build and configure a FastAPI application.

    Args:
        settings: Optional settings override, mainly for tests. Defaults to the cached settings.

    Returns:
        The configured ``FastAPI`` instance.
    """
    settings = settings or get_settings()
    configure_logging(settings.log_level)

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Decision support for fraud analysts screening synthetic bank account applications.",
        lifespan=lifespan,
    )
    # Kept on the app so the lifespan and routes use the settings this app was built with (tests pass overrides).
    app.state.settings = settings
    # Only the configured front-end origins may call the API from a browser; no wildcard. Content-Type is the
    # only request header needed: it also covers the multipart/form-data upload of POST /api/files/analyze.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type"],
    )
    add_request_logging(app)
    register_exception_handlers(app)
    app.include_router(health.router)
    app.include_router(model.router)
    app.include_router(predict.router)
    app.include_router(predictions.router)
    app.include_router(stats.router)
    app.include_router(chat.router)
    app.include_router(files.router)
    return app


app = create_app()
