"""Service logging and a request-timing middleware.

Only the method, path, status code and duration are logged. Request bodies are never logged,
because they hold application values that must not be stored (NFR004, decision D1).
"""

import logging
import time

from fastapi import FastAPI, Request

LOGGER_NAME = "fraud_api"


def configure_logging(level: str) -> logging.Logger:
    """Set up the service logger with a plain one-line format.

    Args:
        level: Logging level name such as ``"INFO"`` or ``"DEBUG"``.

    Returns:
        The configured service logger.
    """
    logger = logging.getLogger(LOGGER_NAME)
    # Guard against adding a second handler when the app factory runs more than once (tests).
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
        logger.addHandler(handler)
    logger.setLevel(level.upper())
    # Stop records reaching the root logger so uvicorn does not print them twice.
    logger.propagate = False
    return logger


def add_request_logging(app: FastAPI) -> None:
    """Register a middleware that logs one line per request.

    Args:
        app: The FastAPI application to instrument.
    """
    logger = logging.getLogger(LOGGER_NAME)

    @app.middleware("http")
    async def log_request(request: Request, call_next):
        """Time the request and log its method, path, status and duration in milliseconds.

        Args:
            request: The incoming request (its body is never read here).
            call_next: The next handler in the middleware chain.

        Returns:
            The response produced by the rest of the application.
        """
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start) * 1000
        logger.info(
            "%s %s %s %.1fms", request.method, request.url.path, response.status_code, duration_ms
        )
        return response
