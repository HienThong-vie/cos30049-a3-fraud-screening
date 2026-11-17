"""Health-check endpoint used by the front-end status bar and by deployment checks."""

from fastapi import APIRouter, Request

from app.schemas.health import HealthResponse
from app.services.chat import current_backend
from app.services.model_service import MODEL_VERSION

router = APIRouter(prefix="/api", tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health",
    description="Reports whether the API is up, whether the model is loaded and the FraudLM chat status.",
)
def read_health(request: Request) -> HealthResponse:
    """Return the current service health.

    Args:
        request: The request, used to read the model and chat backend held on ``app.state``.

    Returns:
        A ``HealthResponse``: status ``ok`` when the model is loaded, ``degraded`` when it is not.
        ``fraudlm_status`` is "off", "loading", "ready" or "failed"; ``fraudlm_enabled`` is true only when
        it is "ready", so the front end knows chat answers are templates whenever it is false.
    """
    state = request.app.state
    _, fraudlm_status = current_backend(state)
    loaded = getattr(state, "model", None) is not None
    return HealthResponse(
        status="ok" if loaded else "degraded",
        model_loaded=loaded,
        model_version=MODEL_VERSION if loaded else None,
        fraudlm_enabled=fraudlm_status == "ready",
        fraudlm_status=fraudlm_status,
    )
