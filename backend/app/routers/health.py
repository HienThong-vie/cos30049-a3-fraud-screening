"""Health-check endpoint used by the front-end status bar and by deployment checks."""

from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.schemas.health import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health",
    description="Reports whether the API is up, whether the model is loaded and whether chat is on.",
)
def read_health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return the current service health.

    Args:
        settings: Injected application settings.

    Returns:
        A ``HealthResponse``. The model fields are placeholders until the model service
        is added (task K04), so ``model_loaded`` is False and ``model_version`` is null.
    """
    return HealthResponse(
        status="ok",
        model_loaded=False,
        model_version=None,
        fraudlm_enabled=settings.fraudlm_enabled,
    )
