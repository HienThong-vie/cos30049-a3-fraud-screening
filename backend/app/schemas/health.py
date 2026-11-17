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
        description="True only when fraudlm_status is 'ready'; while false, chat answers are templates."
    )
    fraudlm_status: Literal["off", "loading", "ready", "failed"] = Field(
        description="'off' when FRAUDLM_ENABLED is false; 'loading' while the language model loads in the "
        "background; 'ready' once it can answer; 'failed' if loading failed (chat stays on templates).",
        examples=["off"],
    )
