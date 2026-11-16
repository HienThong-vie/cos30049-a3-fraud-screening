"""Request and response models for ``POST /api/predict`` and the prediction history."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.application import Application

#: The two review labels. The app never approves, rejects or blocks (OOS03).
ReviewLabel = Literal["Needs review", "Below review threshold"]
#: False-positive-rate budgets that have a calibrated threshold.
FprBudget = Literal[0.05, 0.01]


class PredictRequest(BaseModel):
    """Body of ``POST /api/predict``."""

    model_config = ConfigDict(extra="forbid")

    application: Application = Field(description="The 26 raw application fields.")
    fpr_budget: FprBudget = Field(default=0.05, description="Review budget: 0.05 (headline) or 0.01.")


class Factor(BaseModel):
    """One non-protected raw field and its contribution to the model score."""

    field: str = Field(description="Raw field name the contribution is mapped back to.", examples=["velocity_6h"])
    label: str = Field(description="Human-readable field label.", examples=["Applications in last 6 hours"])
    direction: Literal["increases", "decreases"] = Field(description="Whether the field pushes the score up or down.")
    contribution: float = Field(
        description="Signed contribution in raw model output (log-odds) units; with the base value they sum to the raw output."
    )


class PredictResponse(BaseModel):
    """Result of scoring one application. Holds no application values."""

    id: str = Field(description="Identifier of this result in the history.", examples=["p_3f9a1c"])
    score: float = Field(ge=0, le=1, description="Model score, rounded to 12 decimals. Not a probability.")
    threshold: float = Field(description="Review threshold for the chosen budget.")
    fpr_budget: FprBudget = Field(description="Budget the threshold belongs to.")
    label: ReviewLabel = Field(description="'Needs review' when score >= threshold.")
    factors: list[Factor] = Field(description="Top non-protected factors, largest absolute contribution first.")
    model_version: str = Field(description="Model identifier.", examples=["feature_policy_v4"])
    scored_at: datetime = Field(description="UTC time of scoring (ISO 8601).")
    notice: str = Field(description="Decision-support notice shown with the result.")


class PredictionRecord(BaseModel):
    """One history entry: the result without the model version, notice or any form value (D1)."""

    id: str
    scored_at: datetime
    score: float = Field(ge=0, le=1)
    threshold: float
    fpr_budget: FprBudget
    label: ReviewLabel
    factors: list[Factor]


class PredictionList(BaseModel):
    """Response of ``GET /api/predictions``."""

    items: list[PredictionRecord] = Field(description="Newest first. Empty after a restart.")
    count: int = Field(ge=0, description="Number of items.")
