"""Request and response models for the optional ``POST /api/chat`` endpoint.

The request may carry a result summary (``context``) so the answer can talk about the case on screen.
It holds only what ``POST /api/predict`` returned (score, threshold, budget, label, factors) and never
application values: unknown keys are rejected, protected attributes cannot appear as factors (OOS07),
and the threshold and label must agree with the frozen A2 thresholds, so a client cannot make the chat
repeat numbers that did not come from the model.
"""

import math
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, WrapValidator, field_validator, model_validator
from pydantic_core import PydanticCustomError

from app.schemas.predict import FprBudget, ReviewLabel, _strict_budget
from app.services.model_card import budget_thresholds
from app.services.scoring import label_for
from model.bundle import PROTECTED_FIELDS
from model.validation import load_fields

#: Longest question accepted, in characters (after trimming spaces).
MAX_MESSAGE_LENGTH = 500
#: Most factors a context may carry; ``POST /api/predict`` returns five.
MAX_CONTEXT_FACTORS = 10
#: Allowed gap between a sent threshold and the stored one. The API returns thresholds rounded to 12
#: decimals, so anything closer than 1e-9 is the same threshold.
THRESHOLD_TOLERANCE = 1e-9

MESSAGE_EMPTY = "message must contain a question (it is empty or only spaces)"
MESSAGE_TOO_LONG = f"message must be at most {MAX_MESSAGE_LENGTH} characters"
BOTH_CONTEXTS = "Send either prediction_id or context, not both"


class ChatFactor(BaseModel):
    """One factor from a ``POST /api/predict`` result, as sent back by the client."""

    model_config = ConfigDict(extra="forbid")

    field: str = Field(description="One of the 26 model fields.", examples=["velocity_6h"])
    # Accepted so the client can send factors exactly as /api/predict returned them; the answer uses
    # the schema's own label, so client text is never repeated.
    label: str | None = Field(default=None, max_length=120, description="Ignored; the schema label is used.")
    direction: Literal["increases", "decreases"]
    contribution: float = Field(description="Signed contribution (log-odds units) from /api/predict.")

    @field_validator("field")
    @classmethod
    def _model_field_only(cls, value: str) -> str:
        """Reject protected attributes and names that are not model inputs.

        Raises:
            PydanticCustomError: ``protected_attribute`` (OOS07) or ``unknown_field``.
        """
        if value in PROTECTED_FIELDS:
            raise PydanticCustomError(
                "protected_attribute",
                "Protected attributes (customer_age, income, employment_status) are not model inputs and "
                "are never a reason for a result",
            )
        if value not in load_fields():
            raise PydanticCustomError("unknown_field", "factor field must be one of the 26 model fields")
        return value

    @field_validator("contribution")
    @classmethod
    def _finite(cls, value: float) -> float:
        """Reject NaN and infinity, which JSON parsers may let through.

        Raises:
            PydanticCustomError: ``finite_number``.
        """
        if not math.isfinite(value):
            raise PydanticCustomError("finite_number", "contribution must be a finite number")
        return value


class ChatContext(BaseModel):
    """Result summary the answer is grounded on: the fields of a predict response, no form values."""

    model_config = ConfigDict(extra="forbid")

    score: float = Field(ge=0, le=1, description="Model score from /api/predict (not a probability).")
    threshold: float = Field(description="Review threshold returned with that score.")
    fpr_budget: Annotated[FprBudget, WrapValidator(_strict_budget)] = Field(description="0.05 or 0.01.")
    label: ReviewLabel
    factors: list[ChatFactor] = Field(default_factory=list, max_length=MAX_CONTEXT_FACTORS)

    @model_validator(mode="after")
    def _matches_frozen_thresholds(self) -> "ChatContext":
        """Check the threshold and label against thresholds.json and the A2 rule.

        Why: the chat repeats these numbers, so they must be the served ones, not values a client chose.

        Raises:
            PydanticCustomError: ``threshold_mismatch`` or ``label_mismatch``.
        """
        stored = budget_thresholds()[self.fpr_budget]
        if abs(self.threshold - stored) > THRESHOLD_TOLERANCE:
            raise PydanticCustomError(
                "threshold_mismatch", "threshold must be the review threshold returned for this fpr_budget"
            )
        if label_for(self.score, stored) != self.label:
            raise PydanticCustomError(
                "label_mismatch", "label must match the score and threshold (Needs review when score >= threshold)"
            )
        return self


class ChatRequest(BaseModel):
    """Body of ``POST /api/chat``."""

    model_config = ConfigDict(extra="forbid")

    message: str = Field(
        min_length=1, max_length=MAX_MESSAGE_LENGTH, description="The analyst's question (1 to 500 characters)."
    )
    prediction_id: str | None = Field(
        default=None, max_length=64, description="History id the question is about; the stored summary is used."
    )
    context: ChatContext | None = Field(default=None, description="Result summary to ground the answer on.")

    @field_validator("message")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        """Trim the question and reject one made only of spaces.

        Raises:
            PydanticCustomError: ``string_too_short``.
        """
        value = value.strip()
        if not value:
            raise PydanticCustomError("string_too_short", MESSAGE_EMPTY)
        return value

    @model_validator(mode="after")
    def _one_context(self) -> "ChatRequest":
        """Allow at most one source of case context, so it is clear which result the answer describes.

        Raises:
            PydanticCustomError: ``context_conflict``.
        """
        if self.prediction_id is not None and self.context is not None:
            raise PydanticCustomError("context_conflict", BOTH_CONTEXTS)
        return self


#: Supported question types; ``smalltalk`` is a greeting, thanks or goodbye; ``fallback`` is anything else
#: (the supported-questions list, or a general answer from FraudLM in model mode).
ChatIntent = Literal[
    "score", "factors", "threshold", "trend", "performance", "fairness", "scope", "privacy",
    "protected", "override", "smalltalk", "fallback",
]


class ChatResponse(BaseModel):
    """Answer to a chat message."""

    reply: str = Field(description="Answer text. Says 'model score', never calls it a probability.")
    source: Literal["template", "fraudlm"] = Field(description="'template' unless the FraudLM backend answered.")
    intent: ChatIntent = Field(description="Question type the answer was built for.")
    sources: list[str] = Field(
        description="API resources the numbers in the reply come from, e.g. '/api/model' or 'prediction'."
    )
    note: str | None = Field(default=None, description="Why a template answer was used when FraudLM is enabled.")
    disclaimer: str = Field(description="Decision-support reminder shown with the reply.")
