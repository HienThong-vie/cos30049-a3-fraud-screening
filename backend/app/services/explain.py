"""Factor explanations: CatBoost SHAP values for one scored application, mapped back to the 26 raw fields.

``get_feature_importance(type='ShapValues')`` gives one value per column CatBoost receives (44, after
``FeatureScreen`` and ``NativeFrame``) plus the expected value last. In log-odds units:

    expected_value + sum(feature contributions) == raw model output, and sigmoid(raw) == model score.

Each column is mapped back to the raw field or fields it is built from (``FEATURE_SOURCES``):

- a raw field maps to itself; ``<field>_missing`` and ``<field>_log1p`` map to ``<field>``;
- a feature built from two fields (the velocity ratios, ``device_emails_foreign``, ``phone_both_invalid``,
  ``payment_device``) is split **equally**, since tree SHAP gives one value per column and no finer split;
- ``missing_numeric_count`` is split equally between the fields missing in this application, or, when none is
  missing, between the six fields that can be missing (all six together set a count of zero).

Every split keeps the total, so the per-field values plus the expected value still sum to the raw output.
Protected attributes are not model inputs and can never be a factor (OOS07); this is checked at import and
on every result. The mapping table is in ``model/MODEL_CARD.md`` ("Factor explanations").
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import numpy as np
from catboost import Pool

from model.bundle import PROTECTED_FIELDS, RAW_FIELDS, LoadedModel, catboost_frame
from model.validation import load_fields

#: Number of factors returned with a prediction (contract: "top non-protected factors").
TOP_FACTORS = 5

#: Engineered column holding the number of missing numeric fields in the application.
MISSING_COUNT_FIELD = "missing_numeric_count"

#: Engineered features and the raw fields they are built from (``baf_features``).
#: ``missing_numeric_count`` is resolved per application (see ``sources_for``), so it is listed empty here.
ENGINEERED_SOURCES: dict[str, tuple[str, ...]] = {
    "prev_address_months_count_missing": ("prev_address_months_count",),
    "current_address_months_count_missing": ("current_address_months_count",),
    "intended_balcon_amount_missing": ("intended_balcon_amount",),
    "bank_months_count_missing": ("bank_months_count",),
    "session_length_in_minutes_missing": ("session_length_in_minutes",),
    "device_distinct_emails_8w_missing": ("device_distinct_emails_8w",),
    MISSING_COUNT_FIELD: (),
    "velocity_6h_log1p": ("velocity_6h",),
    "velocity_24h_log1p": ("velocity_24h",),
    "velocity_4w_log1p": ("velocity_4w",),
    "zip_count_4w_log1p": ("zip_count_4w",),
    "bank_branch_count_8w_log1p": ("bank_branch_count_8w",),
    "device_distinct_emails_8w_log1p": ("device_distinct_emails_8w",),
    "velocity_6h_to_velocity_24h": ("velocity_6h", "velocity_24h"),
    "velocity_24h_to_velocity_4w": ("velocity_24h", "velocity_4w"),
    "device_emails_foreign": ("device_distinct_emails_8w", "foreign_request"),
    "phone_both_invalid": ("phone_home_valid", "phone_mobile_valid"),
    "payment_device": ("payment_type", "device_os"),
}

#: Full mapping: every raw field maps to itself, then the engineered features above.
FEATURE_SOURCES: dict[str, tuple[str, ...]] = {name: (name,) for name in RAW_FIELDS} | ENGINEERED_SOURCES

# Fail at import if a mapping ever points at a protected attribute or a field outside the 26 inputs.
_ALL_SOURCES = {source for sources in FEATURE_SOURCES.values() for source in sources}
if _ALL_SOURCES & set(PROTECTED_FIELDS) or not _ALL_SOURCES <= set(RAW_FIELDS):
    raise RuntimeError("Explanation mapping refers to a protected or unknown field")


class ExplanationError(RuntimeError):
    """The model frame has a column the mapping does not cover, or the values do not add up."""


@dataclass(frozen=True)
class Explanation:
    """SHAP values for one application in log-odds units; the model score is ``sigmoid(raw_output)``.

    ``by_feature`` holds the 44 model columns, ``by_field`` the 26 raw fields; both sum to the same total.
    """

    expected_value: float
    raw_output: float
    by_feature: dict[str, float]
    by_field: dict[str, float]


@lru_cache(maxsize=1)
def field_labels() -> dict[str, str]:
    """Schema label of each of the 26 fields."""
    return {name: spec["label"] for name, spec in load_fields().items()}


def check_mapping(columns: Sequence[str]) -> None:
    """Raise ``ExplanationError`` if any model column has no mapping to raw fields."""
    unmapped = [name for name in columns if name not in FEATURE_SOURCES]
    if unmapped:
        raise ExplanationError(f"No raw-field mapping for model columns: {', '.join(unmapped)}")


def sources_for(feature: str, missing_fields: Sequence[str], countable_fields: Sequence[str]) -> tuple[str, ...]:
    """Raw fields that share one model column's contribution equally."""
    if feature == MISSING_COUNT_FIELD:
        # The count is driven by the fields that are missing; a count of zero by all of them being present.
        return tuple(missing_fields) or tuple(countable_fields)
    return FEATURE_SOURCES[feature]


def explain_many(model: LoadedModel, applications: Sequence[Mapping[str, Any]]) -> list[Explanation]:
    """SHAP contributions of several completed 26-field applications with ONE CatBoost call (same values, faster).

    Raises ``ExplanationError`` for an unmapped model column or a per-field total that does not match.
    """
    applications = list(applications)
    if not applications:
        return []
    frame = catboost_frame(model, applications)
    columns = list(frame.columns)
    check_mapping(columns)
    classifier = model.pipeline[-1]
    pool = Pool(frame, cat_features=classifier.get_cat_feature_indices())
    # Shape (n_rows, n_columns + 1): one value per column, then the expected value, for each row.
    matrix = np.asarray(classifier.get_feature_importance(data=pool, type="ShapValues"), dtype="float64")

    # The six "<field>_missing" flags kept by FeatureScreen say which fields can be, and are, missing.
    flags = [name for name in columns if name.endswith("_missing")]
    countable = [FEATURE_SOURCES[name][0] for name in flags]
    flag_values = frame[flags].to_numpy() if flags else np.zeros((len(frame), 0))

    explanations = []
    for row, values in enumerate(matrix):
        by_feature = {name: float(value) for name, value in zip(columns, values[:-1])}
        expected_value = float(values[-1])
        missing = [field for field, flag in zip(countable, flag_values[row]) if int(flag) == 1]

        by_field = {name: 0.0 for name in RAW_FIELDS}
        for feature, contribution in by_feature.items():
            sources = sources_for(feature, missing, countable)
            share = contribution / len(sources)
            for source in sources:
                by_field[source] += share

        total = sum(by_feature.values())
        # The split must keep the total; a mismatch means the mapping lost or doubled a contribution.
        if not np.isclose(sum(by_field.values()), total, rtol=0.0, atol=1e-9):
            raise ExplanationError("Per-field contributions do not add up to the model output")
        explanations.append(Explanation(expected_value, expected_value + total, by_feature, by_field))
    return explanations


def explain(model: LoadedModel, application: Mapping[str, Any]) -> Explanation:
    """SHAP contributions of one completed 26-field application (from ``complete_application``)."""
    return explain_many(model, [application])[0]


def factors_from(explanation: Explanation, top_n: int = TOP_FACTORS) -> list[dict[str, Any]]:
    """Top raw fields by absolute contribution as ``{field, label, direction, contribution}``; zeros are left out."""
    labels = field_labels()
    ranked = sorted(
        ((name, value) for name, value in explanation.by_field.items() if value != 0.0),
        key=lambda item: abs(item[1]),
        reverse=True,
    )
    factors = [
        {
            "field": name,
            "label": labels.get(name, name),
            "direction": "increases" if value > 0 else "decreases",
            "contribution": value,
        }
        for name, value in ranked[:top_n]
    ]
    # Defence in depth for OOS07: a protected attribute must never be given as a reason.
    if any(factor["field"] in PROTECTED_FIELDS for factor in factors):
        raise ExplanationError("A protected attribute appeared among the factors")
    return factors


def top_factors(model: LoadedModel, application: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Factor provider for ``score_application``: the top ``TOP_FACTORS`` fields of one application."""
    return factors_from(explain(model, application), TOP_FACTORS)
