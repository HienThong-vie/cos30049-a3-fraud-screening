"""Model lifecycle for the API: load the champion once at start-up and expose it to routes.

It loads the bundle, records whether loading worked, and offers a dependency that routes use to
require a loaded model. Preprocessing and scoring of one application live in ``app.services.scoring``,
which works on the object loaded here and never reloads it.
"""

import logging

from fastapi import FastAPI, Request

from app.core.errors import ModelUnavailableError
from model.bundle import LoadedModel, load_bundle

LOGGER = logging.getLogger("fraud_api")

#: Experiment name reported as ``model_version`` (A2 ``feature_policy_v4``; see model/MODEL_CARD.md section 1).
MODEL_VERSION = "feature_policy_v4"


def load_model_into_state(app: FastAPI) -> None:
    """Load the champion once and store the result on ``app.state``.

    A failure is logged (exception type only) and recorded, never raised, so the API still
    starts and ``/api/health`` can report ``degraded``.

    Args:
        app: The application whose ``state.model`` is set to a ``LoadedModel`` or ``None``.
    """
    try:
        app.state.model = load_bundle()
    except Exception as exc:  # any load problem must leave the app running in degraded mode
        app.state.model = None
        LOGGER.error("Model failed to load: %s", type(exc).__name__)


def get_loaded_model(request: Request) -> LoadedModel:
    """Dependency that returns the loaded model or signals 503.

    Args:
        request: The current request (gives access to ``app.state``).

    Returns:
        The ``LoadedModel`` held on the app.

    Raises:
        ModelUnavailableError: If the model failed to load.
    """
    model = getattr(request.app.state, "model", None)
    if model is None:
        raise ModelUnavailableError()
    return model
