"""Response models for ``GET /api/stats/{chart}``: aggregate chart data only, never rows."""

from typing import Literal

from pydantic import BaseModel, Field


class StatsFilters(BaseModel):
    """Filters that were applied to the response."""

    months: str = Field(description="Inclusive month range 'a-b', 0 to 7.", examples=["0-7"])
    feature: str | None = Field(default=None, description="Feature used by the category chart.")


class MonthlyPoint(BaseModel):
    """Fraud rate for one month."""

    month: int = Field(ge=0, le=7)
    applications: int
    fraud_count: int
    fraud_rate: float = Field(description="Percent of applications that are fraud.")


class CategoryPoint(BaseModel):
    """Fraud rate for one level of the chosen feature."""

    level: str
    applications: int
    fraud_count: int
    fraud_rate: float = Field(description="Percent of applications that are fraud.")


class ScoreBin(BaseModel):
    """One histogram bin of model scores."""

    start: float
    end: float
    applications: int
    fraud_count: int


class MonthlyStats(BaseModel):
    """``GET /api/stats/monthly``."""

    chart: Literal["monthly"]
    filters: StatsFilters
    points: list[MonthlyPoint]


class CategoryStats(BaseModel):
    """``GET /api/stats/category``."""

    chart: Literal["category"]
    filters: StatsFilters
    points: list[CategoryPoint]


class ScoreDistributionStats(BaseModel):
    """``GET /api/stats/score_distribution``."""

    chart: Literal["score_distribution"]
    filters: StatsFilters
    thresholds: dict[str, float] = Field(description="Review threshold per budget, keyed '0.05' and '0.01'.")
    bins: list[ScoreBin]


#: Union returned by the stats route; ``chart`` tells the client which one it got.
StatsResponse = MonthlyStats | CategoryStats | ScoreDistributionStats
