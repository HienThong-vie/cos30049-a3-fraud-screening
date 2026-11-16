"""Model card and input schema endpoints."""

from fastapi import APIRouter, Depends

from app.schemas.errors import ErrorResponse
from app.schemas.model_info import ModelCard, SchemaResponse
from app.services.model_card import build_model_card, build_schema
from app.services.model_service import get_loaded_model

router = APIRouter(prefix="/api", tags=["model"])


@router.get(
    "/model",
    response_model=ModelCard,
    summary="Model card",
    description="Thresholds per FPR budget, exploratory test metrics, fairness note and limitations.",
    responses={503: {"model": ErrorResponse, "description": "Model not loaded."}},
    dependencies=[Depends(get_loaded_model)],
)
def read_model_card() -> ModelCard:
    """Return the model card.

    Returns:
        The ``ModelCard``. The dependency answers 503 when the model is not loaded.
    """
    return build_model_card()


@router.get(
    "/schema",
    response_model=SchemaResponse,
    summary="Input field rules",
    description="The 26 model inputs with kind, range, options and nullability. The form and the server both use it.",
)
def read_schema() -> SchemaResponse:
    """Return the input schema.

    Returns:
        The ``SchemaResponse`` built from ``model/schema.json``.
    """
    return build_schema()
