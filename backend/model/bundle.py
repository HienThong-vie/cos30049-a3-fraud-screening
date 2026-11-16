"""Load the frozen A2 v4 champion and score raw BAF applications exactly as the A2 worker did.

This module is the only place that touches ``champion.joblib``. The model service (K04) calls
``load_bundle()`` once in the FastAPI lifespan and keeps the returned ``LoadedModel``; every request then
calls ``score_records()`` on the in-memory object. Nothing here retrains, re-tunes or re-picks a threshold.

Scoring path (same steps and order as ``baf/experiment_suite/utils/worker.py`` in the A2 repository):

1. the 26 raw fields, with missing values as ``None``/NaN (the old ``-1`` codes are also accepted);
2. ``replace_missing_sentinels``: ``-1`` codes, and any negative ``intended_balcon_amount``, become missing;
3. ``baf_features``: 60 candidate features;
4. the pipeline: ``FeatureScreen`` keeps 44 columns, ``NativeFrame`` prepares them, CatBoost scores;
5. the fraud-class score is rounded to the bundle's ``prediction_decimals`` (12), as A2 did.

A score is flagged for review when ``score >= threshold`` (A2 rule), using the full-precision threshold
stored in the bundle for the chosen FPR budget.
"""
from __future__ import annotations

import hashlib
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable, Mapping

import joblib
import numpy as np
import pandas as pd

from .vendor import upgrade_support
from .vendor.ai4cyber.data import replace_missing_sentinels

MODEL_DIR = Path(__file__).resolve().parent
CHAMPION_PATH = MODEL_DIR / 'champion.joblib'
# SHA-256 of evaluation/baf/feature_policy_v4/champion.joblib in the A2 repository
# (also frozen in A2 configs/final_models.json). A different file must never be served.
CHAMPION_SHA256 = '6655ca84af79c1a6bbdf8b5a61e5fd8178320476ef257c34da7b4f1f8a2927a3'

# The 26 model inputs, in the order of the bundle's first 26 feature columns.
RAW_FIELDS: tuple[str, ...] = (
    'name_email_similarity', 'prev_address_months_count', 'current_address_months_count',
    'days_since_request', 'intended_balcon_amount', 'payment_type', 'zip_count_4w', 'velocity_6h',
    'velocity_24h', 'velocity_4w', 'bank_branch_count_8w', 'date_of_birth_distinct_emails_4w',
    'credit_risk_score', 'email_is_free', 'housing_status', 'phone_home_valid', 'phone_mobile_valid',
    'bank_months_count', 'has_other_cards', 'proposed_credit_limit', 'foreign_request', 'source',
    'session_length_in_minutes', 'device_os', 'keep_alive_session', 'device_distinct_emails_8w',
)
CATEGORY_FIELDS = frozenset({'payment_type', 'housing_status', 'source', 'device_os'})
# Protected attributes (OOS07): never model inputs, never collected, never shown as a reason.
PROTECTED_FIELDS = ('customer_age', 'income', 'employment_status')
# Budgets A3 serves, mapped to the bundle's policy keys ('point' policy, no review-capacity limit).
SERVED_BUDGETS: dict[float, str] = {0.05: 'point|0.05|none', 0.01: 'point|0.01|none'}
HEADLINE_BUDGET = 0.05


class ModelPackageError(RuntimeError):
    """The model file is missing, altered or does not have the structure the A2 worker relied on."""


@dataclass(frozen=True)
class LoadedModel:
    """The unpickled champion plus the bundle facts the API needs; built once at startup."""

    pipeline: Any
    feature_columns: tuple[str, ...]
    thresholds: dict[float, float]
    prediction_decimals: int
    selected_model: str
    variant: str
    sha256: str
    extra: dict[str, Any] = field(default_factory=dict)

    def threshold(self, fpr_budget: float) -> float:
        """Full-precision review threshold for a served FPR budget (0.05 or 0.01)."""
        try:
            return self.thresholds[float(fpr_budget)]
        except KeyError:
            raise ValueError(f'Unsupported FPR budget {fpr_budget}; use one of {sorted(self.thresholds)}') from None


def file_sha256(path: Path) -> str:
    """Hex SHA-256 of a file, read in chunks."""
    digest = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()


def register_pickle_aliases() -> None:
    """Make ``import upgrade_support`` resolve to the vendored module.

    The pickle stores its pipeline steps as ``upgrade_support.FeatureScreen`` and
    ``upgrade_support.NativeFrame``; unpickling fails unless that top-level name exists.
    """
    sys.modules['upgrade_support'] = upgrade_support


def load_bundle(path: Path | str = CHAMPION_PATH, expected_sha256: str | None = CHAMPION_SHA256) -> LoadedModel:
    """Verify, unpickle and check the champion bundle. Call once per process (FastAPI lifespan).

    Raises ``ModelPackageError`` when the file is missing, its hash differs, or the bundle lacks
    the keys and policies the A2 worker used.
    """
    path = Path(path)
    if not path.is_file():
        raise ModelPackageError(f'Model file not found: {path.name}')
    sha = file_sha256(path)
    if expected_sha256 is not None and sha != expected_sha256:
        raise ModelPackageError('Model file hash differs from the frozen A2 champion')
    register_pickle_aliases()
    bundle = joblib.load(path)

    pipeline = bundle.get('model', bundle.get('pipeline'))
    if pipeline is None or 'feature_columns' not in bundle or 'policy_thresholds' not in bundle:
        raise ModelPackageError('Model bundle lacks model, feature_columns or policy_thresholds')
    columns = tuple(bundle['feature_columns'])
    # The first 26 engineered columns are the raw inputs themselves; check the order has not changed.
    if columns[:len(RAW_FIELDS)] != RAW_FIELDS or set(PROTECTED_FIELDS) & set(columns):
        raise ModelPackageError('Model feature columns differ from the expected 26 raw inputs')

    thresholds = {}
    for budget, key in SERVED_BUDGETS.items():
        policy = bundle['policy_thresholds'][key]
        # Same guard as the A2 worker: a policy the calibration month could not support is unusable.
        if not policy['calibration_feasible']:
            raise ModelPackageError(f'Threshold policy {key} is not calibration-feasible')
        thresholds[budget] = float(policy['threshold'])

    return LoadedModel(
        pipeline=pipeline,
        feature_columns=columns,
        thresholds=thresholds,
        prediction_decimals=int(bundle.get('prediction_decimals', 12)),
        selected_model=str(bundle.get('selected_model', 'catboost')),
        variant=str(bundle.get('variant', '')),
        sha256=sha,
        extra={'history_assumptions': list(bundle.get('history_assumptions', []))},
    )


def build_features(records: Iterable[Mapping[str, Any]]) -> pd.DataFrame:
    """Turn raw application records (26 fields each) into the 60-column A2 feature frame.

    Missing values may be ``None``/NaN or the BAF ``-1`` code; both become NaN. Extra keys (including any
    protected attribute) are ignored here; the API layer rejects them before this point.
    """
    records = list(records)
    if not records:
        raise ValueError('No records to score')
    for index, record in enumerate(records):
        absent = [name for name in RAW_FIELDS if name not in record]
        if absent:
            raise ValueError(f'Record {index} is missing fields: {", ".join(absent)}')
    # columns= keeps only the 26 inputs, in the training order.
    frame = pd.DataFrame(records, columns=list(RAW_FIELDS))
    return upgrade_support.baf_features(replace_missing_sentinels(frame))


def score_records(model: LoadedModel, records: Iterable[Mapping[str, Any]]) -> np.ndarray:
    """Model scores (fraud class, 0-1, rounded to 12 decimals) for raw application records."""
    features = build_features(records)[list(model.feature_columns)]
    scores = np.asarray(model.pipeline.predict_proba(features)[:, 1], dtype='float64')
    scores = np.round(scores, model.prediction_decimals)
    if not np.isfinite(scores).all():
        raise ModelPackageError('Model returned non-finite scores')
    return scores


def catboost_frame(model: LoadedModel, records: Iterable[Mapping[str, Any]]) -> pd.DataFrame:
    """The 44-column frame CatBoost actually receives (after FeatureScreen and NativeFrame).

    Explanations (H11) need it: ``get_feature_importance(type='ShapValues')`` must run on this frame.
    """
    features = build_features(records)[list(model.feature_columns)]
    return model.pipeline[:-1].transform(features)
