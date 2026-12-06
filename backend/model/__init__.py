"""Frozen A2 v4 model package: ``champion.joblib``, ``schema.json``, ``thresholds.json``, ``MODEL_CARD.md``,
the loader and scorer (``bundle.py``), the request rules (``validation.py``) and the vendored A2 modules.
"""
from .bundle import load_bundle  # noqa: F401  (re-exported: ``from model import load_bundle``)
