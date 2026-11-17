"""Response model for the service health check."""

from typing import Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Liveness and readiness summary returned by ``GET /api/health``."""

    status: Literal["ok", "degraded"] = Field(
        description="'ok' when the model is loaded; 'degraded' when the API runs without it.", examples=["ok"]
    )
    model_loaded: bool = Field(description="True once the scoring model is in memory.")
    model_version: str | None = Field(
        default=None, description="Identifier of the loaded model, or null before it loads."
    )
    fraudlm_enabled: bool = Field(
        description="True only when FRAUDLM_ENABLED is on and a FraudLM backend is loaded; "
        "while false, chat answers are templates."
    )
