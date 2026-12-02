"""Load the frozen A2 v4 champion once and score raw BAF applications exactly as the A2 worker did.

Scoring path (same steps and order as ``baf/experiment_suite/utils/worker.py`` in the A2 repository):

1. the 26 raw fields, missing values as ``None``/NaN (the old ``-1`` codes are also accepted);
2. ``replace_missing_sentinels``: ``-1`` codes, and any negative ``intended_balcon_amount``, become missing;
3. ``baf_features``: 60 candidate features;
4. the pipeline: ``FeatureScreen`` keeps 44 columns, ``NativeFrame`` prepares them, CatBoost scores;
5. the fraud-class score is rounded to the bundle's ``prediction_decimals`` (12), as A2 did.

A score needs review when ``score >= threshold`` (A2 rule), using the bundle's full-precision threshold.
Nothing here retrains, re-tunes or re-picks a threshold.
"""
from __future__ import annotations

import hashlib
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Mapping

import joblib
import numpy as np
import pandas as pd

from .vendor import upgrade_support
from .vendor.ai4cyber.data import replace_missing_sentinels

MODEL_DIR = Path(__file__).resolve().parent
CHAMPION_PATH = MODEL_DIR / 'champion.joblib'
# SHA-256 of evaluation/baf/feature_policy_v4/champion.joblib in the A2 repository; no other file is served.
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


class ModelPackageError(RuntimeError):
    """The model file is missing, altered or not shaped as the A2 worker expected."""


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

    def threshold(self, fpr_budget: float) -> float:
        """Full-precision review threshold for a served FPR budget (0.05 or 0.01)."""
        try:
            return self.thresholds[float(fpr_budget)]
        except KeyError:
            raise ValueError(f'Unsupported FPR budget {fpr_budget}; use one of {sorted(self.thresholds)}') from None


def file_sha256(path: Path) -> str:
    """Hex SHA-256 of a file, read in 1 MB chunks."""
    digest = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()


def load_bundle(path: Path | str = CHAMPION_PATH, expected_sha256: str | None = CHAMPION_SHA256) -> LoadedModel:
    """Verify, unpickle and check the champion; raises ``ModelPackageError`` on any mismatch. Call once per process."""
    path = Path(path)
    if not path.is_file():
        raise ModelPackageError(f'Model file not found: {path.name}')
    sha = file_sha256(path)
    if expected_sha256 is not None and sha != expected_sha256:
        raise ModelPackageError('Model file hash differs from the frozen A2 champion')
    # The pickle names its steps ``upgrade_support.FeatureScreen``/``NativeFrame``: alias the vendored module.
    sys.modules['upgrade_support'] = upgrade_support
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
    )


def build_features(records: Iterable[Mapping[str, Any]]) -> pd.DataFrame:
    """The 60-column A2 feature frame for raw records; extra keys are ignored (the API rejects them earlier)."""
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
    """The 44-column frame CatBoost receives (after FeatureScreen and NativeFrame); SHAP runs on it."""
    features = build_features(records)[list(model.feature_columns)]
    return model.pipeline[:-1].transform(features)
