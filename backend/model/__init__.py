"""Frozen A2 v4 model package for the A3 back end.

Contents of this folder:

- ``champion.joblib``: the A2 v4 CatBoost pipeline (verified by SHA-256 on load);
- ``schema.json``: the 26 input fields (labels, sections, kinds, ranges, options, nullable, help);
- ``thresholds.json``: the review thresholds per FPR budget, copied from the bundle;
- ``MODEL_CARD.md``: what the model is, its exploratory test results and its limits;
- ``bundle.py``: load once and score raw applications with the A2 preprocessing;
- ``vendor/``: the A2 team modules the pickle and preprocessing need.
"""
from .bundle import (  # noqa: F401  (re-exported for the model service)
    CHAMPION_PATH,
    CHAMPION_SHA256,
    HEADLINE_BUDGET,
    PROTECTED_FIELDS,
    RAW_FIELDS,
    LoadedModel,
    ModelPackageError,
    build_features,
    catboost_frame,
    load_bundle,
    score_records,
)
