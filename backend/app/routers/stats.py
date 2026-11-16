"""Chart statistics endpoint: ``GET /api/stats/{chart}``."""

from fastapi import APIRouter, HTTPException, Query, Response

from app.schemas.errors import ErrorResponse, ValidationErrorResponse
from app.schemas.stats import StatsResponse
from app.services import stats_service as svc

router = APIRouter(prefix="/api", tags=["stats"])

# Parse the aggregate files once when the app is built, so no request reads the disk.
svc.preload()

# The files only change when the data is rebuilt, so a short browser cache is safe.
CACHE_CONTROL = "public, max-age=300"


@router.get(
    "/stats/{chart}",
    response_model=StatsResponse,
    summary="Aggregate chart data",
    description="Counts and rates for the dataset charts (never rows). `chart` is monthly, category or "
    "score_distribution. `months=a-b` filters monthly and category; `feature` selects the category feature.",
    responses={
        404: {"model": ErrorResponse, "description": "Unknown chart."},
        422: {"model": ValidationErrorResponse, "description": "Bad months or feature."},
    },
)
def read_stats(
    chart: str,
    response: Response,
    months: str | None = Query(None, description="Month range such as 0-5 (0 to 7)."),
    feature: str | None = Query(None, description="Category feature name (category chart only)."),
) -> StatsResponse:
    """Serve one chart's aggregate data.

    Args:
        chart: ``monthly``, ``category`` or ``score_distribution``.
        response: Used to set the cache header.
        months: Optional ``a-b`` range; category defaults to 0-5.
        feature: Optional feature for the category chart.

    Returns:
        The chart's response model.

    Raises:
        HTTPException: 404 if the chart name is unknown.
        RequestValidationError: 422 if ``months`` or ``feature`` is invalid.
    """
    if chart not in svc.CHARTS:
        raise HTTPException(status_code=404, detail=f"Unknown chart. Use one of: {', '.join(svc.CHARTS)}.")
    if chart == "monthly":
        result = svc.get_monthly(svc.parse_months(months, None))
    elif chart == "category":
        result = svc.get_category(feature, svc.parse_months(months, svc.DEFAULT_CATEGORY_MONTHS))
    else:
        result = svc.get_score_distribution()
    # Set only on success so error responses are never cached.
    response.headers["Cache-Control"] = CACHE_CONTROL
    return result
