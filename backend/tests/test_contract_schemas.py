"""Checks that the Pydantic contract models accept every example in docs/api-contract.md.

Each example block in the doc is preceded by ``<!-- example: ModelName -->``. The test
parses those blocks and validates them, so the doc and the schemas cannot drift apart.
"""

import copy
import json
import re
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.schemas import chat, errors, files, model_info, predict, stats
from app.schemas.application import PROTECTED_FIELDS
from app.schemas.health import HealthResponse

DOC = Path(__file__).resolve().parents[2] / "docs" / "api-contract.md"
MODELS = {
    "ValidationErrorResponse": errors.ValidationErrorResponse,
    "ErrorResponse": errors.ErrorResponse,
    "HealthResponse": HealthResponse,
    "ModelCard": model_info.ModelCard,
    "SchemaResponse": model_info.SchemaResponse,
    "PredictRequest": predict.PredictRequest,
    "PredictResponse": predict.PredictResponse,
    "MonthlyStats": stats.MonthlyStats,
    "CategoryStats": stats.CategoryStats,
    "ScoreDistributionStats": stats.ScoreDistributionStats,
    "PredictionList": predict.PredictionList,
    "ChatRequest": chat.ChatRequest,
    "ChatResponse": chat.ChatResponse,
    "FileFormatsResponse": files.FileFormatsResponse,
    "FileAnalysisResponse": files.FileAnalysisResponse,
    "FileImportResponse": files.FileImportResponse,
}


def _examples() -> list[tuple[str, dict]]:
    """The (model name, JSON body) pair of each marked example block in the doc."""
    text = DOC.read_text(encoding="utf-8")
    pattern = r"<!-- example: (\w+) -->\s*```json\n(.*?)```"
    return [(name, json.loads(body)) for name, body in re.findall(pattern, text, re.S)]


EXAMPLES = _examples()


def _valid_request() -> dict:
    """Return the doc's predict request body as a fresh dict."""
    return copy.deepcopy(next(body for name, body in EXAMPLES if name == "PredictRequest"))


def test_doc_has_examples_for_every_model() -> None:
    """Every model in the table has at least one example in the doc."""
    assert {name for name, _ in EXAMPLES} == set(MODELS)


@pytest.mark.parametrize("name,body", EXAMPLES, ids=[f"{n}-{i}" for i, (n, _) in enumerate(EXAMPLES)])
def test_doc_example_validates(name: str, body: dict) -> None:
    """Each documented example is accepted by its model."""
    MODELS[name].model_validate(body)


@pytest.mark.parametrize("field", PROTECTED_FIELDS)
def test_protected_fields_rejected(field: str) -> None:
    """customer_age, income and employment_status give an extra_forbidden error (OOS07)."""
    body = _valid_request()
    body["application"][field] = 30
    with pytest.raises(ValidationError) as exc:
        predict.PredictRequest.model_validate(body)
    assert exc.value.errors()[0]["type"] == "extra_forbidden"
    assert exc.value.errors()[0]["loc"][-1] == field


def test_required_and_nullable_fields() -> None:
    """Twenty fields are required; the six nullable ones may be omitted."""
    body = _valid_request()
    app = body["application"]
    assert len(app) == 26
    for name in ("prev_address_months_count", "intended_balcon_amount"):
        app.pop(name)
    predict.PredictRequest.model_validate(body)
    app.pop("zip_count_4w")
    with pytest.raises(ValidationError):
        predict.PredictRequest.model_validate(body)


def test_range_category_binary_and_budget_rules() -> None:
    """Out-of-range numbers, bad codes, bad binaries and bad budgets are rejected."""
    for field, bad in [("velocity_6h", 99999), ("payment_type", "ab"), ("email_is_free", 2)]:
        body = _valid_request()
        body["application"][field] = bad
        with pytest.raises(ValidationError):
            predict.PredictRequest.model_validate(body)
    body = _valid_request()
    body["fpr_budget"] = 0.1
    with pytest.raises(ValidationError):
        predict.PredictRequest.model_validate(body)


def test_openapi_includes_contract_models() -> None:
    """The models build a JSON schema, so FastAPI's /docs can show them."""
    schema = predict.PredictRequest.model_json_schema()
    assert schema["$defs"]["Application"]["additionalProperties"] is False
