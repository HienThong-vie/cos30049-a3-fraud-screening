"""Request and response models for ``POST /api/predict`` and the prediction history."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, WrapValidator
from pydantic_core import PydanticCustomError

from app.schemas.application import Application
from model.validation import RECORD_MESSAGE, check_budget

#: The two review labels. The app never approves, rejects or blocks (OOS03).
ReviewLabel = Literal["Needs review", "Below review threshold"]
#: False-positive-rate budgets that have a calibrated threshold.
FprBudget = Literal[0.05, 0.01]


def _strict_budget(value: Any, handler):
    """Accept only the JSON numbers 0.05 and 0.01 for ``fpr_budget`` (no text, no booleans).

    Args:
        value: The raw JSON value.
        handler: Pydantic's validator for the ``Literal`` type.

    Returns:
        The budget as a float.

    Raises:
        PydanticCustomError: ``literal_error`` with the allowed budgets in the message.
    """
    problem = check_budget(value)
    if problem:
        raise PydanticCustomError(problem[0], problem[1])
    return handler(float(value))


def _strict_record(value: Any, handler):
    """Accept only JSON ``true`` or ``false`` for ``record``; Pydantic alone would also take "yes" or 1.

    Args:
        value: The raw JSON value.
        handler: Pydantic's bool validator.

    Returns:
        The boolean.

    Raises:
        PydanticCustomError: ``bool_type`` for anything that is not a JSON boolean.
    """
    if not isinstance(value, bool):
        raise PydanticCustomError("bool_type", RECORD_MESSAGE)
    return handler(value)


class PredictRequest(BaseModel):
    """Body of ``POST /api/predict``."""

    model_config = ConfigDict(extra="forbid")

    application: Application = Field(description="The 26 raw application fields.")
    fpr_budget: Annotated[FprBudget, WrapValidator(_strict_budget)] = Field(
        default=0.05, description="Review budget: 0.05 (headline) or 0.01."
    )
    record: Annotated[bool, WrapValidator(_strict_record)] = Field(
        default=True,
        description="Keep a history entry for this result. What-if and budget-switch calls send false.",
    )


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
