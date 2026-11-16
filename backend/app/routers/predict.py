"""Scoring endpoint: ``POST /api/predict``.

The body is validated by ``PredictRequest`` (built from ``model/schema.json``), the model comes from
the start-up load through ``get_loaded_model``, and the work is done by ``score_application`` with the
CatBoost factor provider ``top_factors`` (``app.services.explain``). The
route neither logs nor keeps the application: only the result summary goes to the history (D1).
"""

from fastapi import APIRouter, Depends
from fastapi.concurrency import run_in_threadpool

from app.schemas.errors import ErrorResponse, ValidationErrorResponse
from app.schemas.predict import PredictRequest, PredictResponse
from app.services.explain import top_factors
from app.services.history import make_summary, record_prediction
from app.services.model_service import get_loaded_model
from app.services.scoring import score_application
from model.bundle import LoadedModel

router = APIRouter(prefix="/api", tags=["predict"])


@router.post(
    "/predict",
    response_model=PredictResponse,
    summary="Score one application",
    description="Scores one synthetic application at the 5% (default) or 1% FPR budget and returns the "
    "model score, the review threshold, the review label and the top non-protected factors. The label "
    "compares the score with the full-precision threshold, so clients show `label` as sent. "
    "`record: false` (what-if and budget-switch calls) skips the history entry.",
    responses={
        422: {"model": ValidationErrorResponse, "description": "A field rule, protected field or bad budget."},
        503: {"model": ErrorResponse, "description": "The scoring model is not loaded (MODEL_UNAVAILABLE)."},
        500: {"model": ErrorResponse, "description": "Unexpected error (INTERNAL_ERROR)."},
    },
)
async def predict(body: PredictRequest, model: LoadedModel = Depends(get_loaded_model)) -> PredictResponse:
    """Score one application and, unless ``record`` is false, add its summary to the history.

    Args:
        body: The validated request: application, FPR budget and record flag.
        model: The champion loaded once at start-up.

    Returns:
        The scoring result; it holds no application values.

    Raises:
        ModelUnavailableError: Through the dependency, answered as 503 ``MODEL_UNAVAILABLE``.
    """
    application = body.application.model_dump()
    # Scoring is CPU-bound (feature building and CatBoost); a worker thread keeps the event loop free
    # for other requests such as health checks and chart data.
    result = await run_in_threadpool(score_application, model, application, body.fpr_budget, top_factors)
    data = result.to_dict()
    if body.record:
        record_prediction(make_summary(data))
    return PredictResponse.model_validate(data)
