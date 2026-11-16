"""Response model for the service health check."""

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Liveness and readiness summary returned by ``GET /api/health``."""

    status: str = Field(description="'ok' when the API process is running.", examples=["ok"])
    model_loaded: bool = Field(description="True once the scoring model is in memory.")
    model_version: str | None = Field(
        default=None, description="Identifier of the loaded model, or null before it loads."
    )
    fraudlm_enabled: bool = Field(description="True when the optional chat model is switched on.")
