"""Tests for ``GET /api/stats/{chart}`` (H04a) and the generic HTTP error codes (K03 nit)."""

import pytest
from fastapi import HTTPException

from app.main import create_app
from app.services.stats_service import wilson

FEATURES = [
    "payment_type", "housing_status", "source", "device_os", "email_is_free", "foreign_request",
    "has_other_cards", "keep_alive_session", "phone_home_valid", "phone_mobile_valid", "proposed_credit_limit",
]


def test_monthly_returns_all_months(client):
    """All eight months come back with the contract fields and a cache header."""
    r = client.get("/api/stats/monthly")
    assert r.status_code == 200
    body = r.json()
    assert body["chart"] == "monthly" and body["unit"] == "percent" and body["ci"] == "95% Wilson"
    assert [row["month"] for row in body["rows"]] == list(range(8))
    assert body["rows"][0] == {"month": 0, "n": 132440, "frauds": 1500, "rate": 1.132588, "ci_low": 1.076998, "ci_high": 1.191014}
    assert r.headers["cache-control"] == "public, max-age=300"


def test_monthly_months_filter_trims_rows(client):
    """months=6-7 keeps only the test months."""
    rows = client.get("/api/stats/monthly?months=6-7").json()["rows"]
    assert [row["month"] for row in rows] == [6, 7]


def test_wilson_matches_month_zero():
    """The Wilson helper reproduces the published month-0 interval."""
    low, high = wilson(1500, 132440)
    assert round(low * 100, 6) == 1.076998 and round(high * 100, 6) == 1.191014


def test_category_without_feature_lists_features_only(client):
    """Features are listed without levels or by_month; months default to 0-5."""
    body = client.get("/api/stats/category").json()
    assert body["months"] == [0, 5]
    assert [f["name"] for f in body["features"]] == FEATURES
    assert set(body["features"][0]) == {"name", "label", "kind"}
    assert body["feature"] is None and body["overall"] is None and body["levels"] == [] and body["by_month"] == {}


@pytest.mark.parametrize("feature", FEATURES)
def test_category_totals_reconcile_for_every_feature(client, feature):
    """Default months 0-5: levels sum to 794,989 applications and 8,151 frauds."""
    body = client.get(f"/api/stats/category?feature={feature}").json()
    assert body["overall"] == {"n": 794989, "frauds": 8151, "rate": round(8151 / 794989 * 100, 6)}
    assert sum(x["n"] for x in body["levels"]) == 794989
    assert sum(x["frauds"] for x in body["levels"]) == 8151
    for lv in body["levels"]:
        assert lv["ci_low"] <= lv["rate"] <= lv["ci_high"]


def test_category_levels_and_filter(client):
    """Binary levels are numbers; a narrower range changes the totals and by_month."""
    body = client.get("/api/stats/category?feature=email_is_free&months=0-0").json()
    assert body["months"] == [0, 0]
    assert body["overall"]["n"] == 132440 and body["overall"]["frauds"] == 1500
    assert [lv["level"] for lv in body["levels"]] == [0, 1]
    assert all(len(v) == 1 and v[0]["month"] == 0 for v in body["by_month"].values())
    payment = client.get("/api/stats/category?feature=payment_type").json()
    assert [lv["level"] for lv in payment["levels"]] == ["AA", "AB", "AC", "AD", "AE"]
    assert all(len(v) == 6 for v in payment["by_month"].values())


def test_score_distribution_counts_and_threshold_rounding(client):
    """TP 359 / FP 1,767 at 5%; thresholds are rounded to 12 dp."""
    r = client.get("/api/stats/score_distribution")
    body = r.json()
    assert r.status_code == 200 and body["sample_rows"] == 50000
    assert len(body["bin_edges"]) == 41 and len(body["classes"]["fraud"]) == 40
    t5, t1 = body["thresholds"]["0.05"], body["thresholds"]["0.01"]
    assert (t5["value"], t5["tp"], t5["fp"], t5["flagged"]) == (0.300830880968, 359, 1767, 2126)
    assert (t1["value"], t1["tp"], t1["fp"]) == (0.567526347484, 153, 305)


@pytest.mark.parametrize("months", ["8-9", "5-2", "a-b", "3", "1-2-3", "-1-2", "0-8", ""])
def test_bad_months_is_422_with_field_message(client, months):
    """Bad ranges give FastAPI's 422 shape naming the field and the rule."""
    for chart in ("monthly", "category"):
        r = client.get(f"/api/stats/{chart}", params={"months": months})
        assert r.status_code == 422
        issue = r.json()["detail"][0]
        assert issue["loc"] == ["query", "months"]
        assert "months must look like 0-5" in issue["msg"]


@pytest.mark.parametrize("feature", ["customer_age", "income", "employment_status", "device_fraud_count", "month", "nope"])
def test_protected_or_unknown_feature_is_422(client, feature):
    """Protected, excluded and unknown features are rejected and the allowed list is named."""
    r = client.get("/api/stats/category", params={"feature": feature})
    assert r.status_code == 422
    issue = r.json()["detail"][0]
    assert issue["loc"] == ["query", "feature"] and "payment_type" in issue["msg"]


def test_unknown_chart_is_404_with_code(client):
    """An unknown chart name uses the safe {detail, code} shape."""
    r = client.get("/api/stats/nonsense")
    assert r.status_code == 404
    assert r.json()["code"] == "NOT_FOUND" and "cache-control" not in r.headers


def test_other_4xx_codes_are_not_not_found():
    """Statuses outside 404/405 map to their own code or HTTP_ERROR (K03 nit)."""
    from fastapi import APIRouter
    from fastapi.testclient import TestClient

    app = create_app()
    extra = APIRouter()
    for status in (400, 409, 418):
        extra.add_api_route(f"/t{status}", lambda s=status: (_ for _ in ()).throw(HTTPException(s, "x")), methods=["GET"])
    app.include_router(extra)
    with TestClient(app) as c:
        assert c.get("/t400").json()["code"] == "BAD_REQUEST"
        assert c.get("/t409").json()["code"] == "CONFLICT"
        assert c.get("/t418").json()["code"] == "HTTP_ERROR"
