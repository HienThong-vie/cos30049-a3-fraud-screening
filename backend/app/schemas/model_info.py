"""Response models for ``GET /api/model`` (model card) and ``GET /api/schema`` (field rules)."""

from typing import Literal

from pydantic import BaseModel, Field


class BudgetInfo(BaseModel):
    """Threshold and test-month metrics for one false-positive-rate budget."""

    label: str = Field(examples=["5% FPR budget"])
    fpr_budget: float
    threshold: float
    test_recall: float = Field(description="Recall on test months 6-7 (exploratory), 0-1.")
    test_fpr: float = Field(description="False-positive rate on test months 6-7, 0-1.")
    test_precision: float = Field(description="Precision on test months 6-7, 0-1.")
    pr_auc: float = Field(description="PR-AUC on test months 6-7, rounded to 4 dp (same at every budget).")
    roc_auc: float = Field(description="ROC-AUC on test months 6-7, rounded to 4 dp (same at every budget).")
    fraud_cases: int = Field(description="Fraud rows in the test sample (702).")
    tp: int = Field(description="True positives at this threshold.")
    fp: int = Field(description="False positives at this threshold.")
    fn: int = Field(description="False negatives at this threshold.")
    tn: int = Field(description="True negatives at this threshold.")


class ModelCard(BaseModel):
    """Response of ``GET /api/model``."""

    name: str = Field(examples=["CatBoost champion"])
    experiment: str = Field(examples=["feature_policy_v4"])
    sha256: str = Field(description="SHA-256 of the model file.")
    headline_budget: float
    budgets: list[BudgetInfo]
    fairness_note: str
    limitations: list[str]


class Option(BaseModel):
    """One allowed value of a category or binary field."""

    value: str | int
    label: str


class FieldSpec(BaseModel):
    """Rules for one input field, as served by ``GET /api/schema``."""

    name: str
    label: str
    section: str
    kind: Literal["number", "int", "category", "binary"]
    min: float | None = None
    max: float | None = None
    step: float | None = None
    options: list[Option] | None = None
    nullable: bool
    help: str


class SchemaSection(BaseModel):
    """A group of fields shown together on the form."""

    id: str
    title: str
    description: str


class SchemaResponse(BaseModel):
    """Response of ``GET /api/schema`` (the content of ``model/schema.json``)."""

    schema_version: str
    field_count: int
    sections: list[SchemaSection]
    fields: list[FieldSpec]
    not_collected: list[str] = Field(description="Protected or unused fields the API rejects.")
