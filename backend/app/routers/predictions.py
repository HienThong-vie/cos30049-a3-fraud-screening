"""History endpoints: ``GET /api/predictions`` and ``DELETE /api/predictions/{id}``.

The history holds result summaries only (D1); these routes never see or return application values.
"""

from fastapi import APIRouter, HTTPException, Query, Response

from app.schemas.errors import ErrorResponse
from app.schemas.predict import PredictionList
from app.services import history

router = APIRouter(prefix="/api", tags=["predictions"])


@router.get(
    "/predictions",
    response_model=PredictionList,
    summary="List the prediction history",
    description="Result summaries recorded this session, newest first (at most 200 are kept). They hold the "
    "score, threshold, label and top factors, never application values. Empty after a restart.",
    responses={500: {"model": ErrorResponse, "description": "Unexpected error (INTERNAL_ERROR)."}},
)
async def list_predictions(
    limit: int | None = Query(default=None, ge=1, le=history.MAX_HISTORY, description="Return only the newest N items."),
) -> PredictionList:
    """Return the stored history, newest first.

    Args:
        limit: Optional cap on the number of items returned (1 to 200).

    Returns:
        The items and their count.
    """
    items = history.store.list(limit)
    return PredictionList(items=items, count=len(items))


@router.delete(
    "/predictions/{prediction_id}",
    status_code=204,
    summary="Remove one history item",
    responses={
        404: {"model": ErrorResponse, "description": "Unknown id (NOT_FOUND)."},
        500: {"model": ErrorResponse, "description": "Unexpected error (INTERNAL_ERROR)."},
    },
)
async def delete_prediction(prediction_id: str) -> Response:
    """Remove one history entry.

    Args:
        prediction_id: The ``id`` returned by ``POST /api/predict``.

    Returns:
        An empty 204 response.

    Raises:
        HTTPException: 404 when the id is not in the history (handled as ``NOT_FOUND``).
    """
    if not history.store.delete(prediction_id):
        raise HTTPException(status_code=404, detail="Prediction not found.")
    return Response(status_code=204)
