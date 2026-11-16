"""Request and response models for the optional ``POST /api/chat`` endpoint."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    """Body of ``POST /api/chat``."""

    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=500, description="The analyst's question.")
    prediction_id: str | None = Field(default=None, description="History id the question is about, if any.")


class ChatResponse(BaseModel):
    """Answer to a chat message."""

    reply: str
    source: Literal["template", "fraudlm"] = Field(description="'template' when FRAUDLM_ENABLED is false.")
    disclaimer: str = Field(description="Decision-support reminder shown with the reply.")
