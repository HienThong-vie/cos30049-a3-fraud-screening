"""Health-check endpoint used by the front-end status bar and by deployment checks."""

from fastapi import APIRouter, Depends, Request

from app.config import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.model_service import MODEL_VERSION

router = APIRouter(prefix="/api", tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health",
    description="Reports whether the API is up, whether the model is loaded and whether chat is on.",
)
def read_health(request: Request, settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return the current service health.

    Args:
        request: The request, used to read the model held on ``app.state``.
        settings: Injected application settings.

    Returns:
        A ``HealthResponse``: status ``ok`` when the model is loaded, ``degraded`` when it is not.
    """
    loaded = getattr(request.app.state, "model", None) is not None
    return HealthResponse(
        status="ok" if loaded else "degraded",
        model_loaded=loaded,
        model_version=MODEL_VERSION if loaded else None,
        fraudlm_enabled=settings.fraudlm_enabled,
    )
