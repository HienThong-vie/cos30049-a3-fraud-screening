"""FastAPI entry point: builds the application and wires settings, middleware and routers.

Run locally from the ``backend`` folder with ``uvicorn app.main:app --reload``.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.core.logging import add_request_logging, configure_logging
from app.routers import health


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Run start-up and shut-down work around the server's life.

    The model service will load the champion model here exactly once (task K04), so no
    request pays the loading cost.

    Args:
        app: The application being started.

    Yields:
        Control back to FastAPI while the server is running.
    """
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
    # Only the configured front-end origins may call the API from a browser; no wildcard.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type"],
    )
    add_request_logging(app)
    app.include_router(health.router)
    return app


app = create_app()
