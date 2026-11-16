"""Tests for the packaged A2 v4 model (task H01): file integrity, loading, schema, thresholds and scores.

The always-on tests need only ``backend/model`` and ``tests/fixtures/a2_reference_scores.json``. That fixture
holds scores produced by the unmodified A2 worker (see ``scripts/verify_against_a2.py``), so the A3 scoring
path is checked against A2 output, not against itself.

Three tests also use the real BAF Base rows. They run when ``Base.csv.zip`` is found (environment variable
``BAF_BASE_ZIP``, or ``references/data/Base.csv.zip`` in a parent folder) and are skipped otherwise. The CSV is
read from the zip in memory only.

Requirement links: FR004 (score matches the model), FR005 (thresholds), D3 (one schema), D5 (vendored
modules), OOS07 (no protected fields), NFR001 (scoring time).
"""
from __future__ import annotations

import importlib.util
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import pytest

BACKEND = Path(__file__).resolve().parents[1]

from model.bundle import (
    CHAMPION_PATH, CHAMPION_SHA256, PROTECTED_FIELDS, RAW_FIELDS, build_features, file_sha256, load_bundle,
    score_records,
)
from model.vendor.ai4cyber.constants import MISSING_SENTINEL_COLUMNS

MODEL_DIR = BACKEND / 'model'
FIXTURE = json.loads((BACKEND / 'tests' / 'fixtures' / 'a2_reference_scores.json').read_text(encoding='utf-8'))
FIELD_KEYS = {'name', 'label', 'section', 'kind', 'min', 'max', 'step', 'options', 'nullable', 'help'}


def _find_base_zip() -> Path | None:
    """Location of Base.csv.zip, or None when it is not on this machine."""
    if os.environ.get('BAF_BASE_ZIP'):
        path = Path(os.environ['BAF_BASE_ZIP'])
        return path if path.is_file() else None
    for parent in BACKEND.parents:
        candidate = parent / 'references' / 'data' / 'Base.csv.zip'
        if candidate.is_file():
            return candidate
    return None


def _script(name: str):
    """Import a module from backend/scripts (the folder is not a package)."""
    spec = importlib.util.spec_from_file_location(name, BACKEND / 'scripts' / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


BASE_ZIP = _find_base_zip()
needs_base = pytest.mark.skipif(BASE_ZIP is None, reason='Base.csv.zip not available on this machine')


@pytest.fixture(scope='module')
def model():
    """The champion, loaded once for the whole module (as the app does at startup)."""
    return load_bundle()


@pytest.fixture(scope='module')
def schema():
    """The served field schema."""
    return json.loads((MODEL_DIR / 'schema.json').read_text(encoding='utf-8'))


@pytest.fixture(scope='module')
def base():
    """BAF Base rows, read from the zip into memory."""
    return _script('scan_field_ranges').read_base(BASE_ZIP)


# --- file and loading -------------------------------------------------------------------------------

def test_champion_is_the_frozen_a2_file():
    """The packaged model has the SHA-256 frozen in A2 configs/final_models.json."""
    assert file_sha256(CHAMPION_PATH) == CHAMPION_SHA256


def test_bundle_loads_in_a_clean_interpreter_with_vendored_modules_only():
    """Unpickling works with no A2 code on the path: the pipeline classes come from model/vendor."""
    code = ('import sys; sys.path.insert(0, sys.argv[1]); from model import load_bundle; '
            'm = load_bundle(); pre = m.pipeline.steps[0][1]; '
            'print(" ".join(type(s).__module__ for _, s in pre.steps))')
    # -I: isolated mode ignores PYTHONPATH and user site-packages, so nothing from A2 can leak in.
    result = subprocess.run([sys.executable, '-I', '-c', code, str(BACKEND)], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert result.stdout.split() == ['model.vendor.upgrade_support'] * 2


def test_bundle_structure(model):
    """60 pipeline inputs (the first 26 are the raw fields), 44 kept for CatBoost, no protected attribute."""
    assert model.selected_model == 'catboost'
    assert model.variant == 'features_setting0_windowNone'
    assert len(model.feature_columns) == 60
    assert model.feature_columns[:26] == RAW_FIELDS
    screen = model.pipeline.steps[0][1].steps[0][1]
    catboost = model.pipeline.steps[-1][1]
    assert len(screen.columns_) == 44 and list(catboost.feature_names_) == screen.columns_
    assert not set(PROTECTED_FIELDS) & set(model.feature_columns)
    assert type(catboost).__name__ == 'CatBoostClassifier'
    assert model.prediction_decimals == 12


# --- thresholds -------------------------------------------------------------------------------------

def test_thresholds_json_matches_bundle(model):
    """thresholds.json repeats the bundle's thresholds exactly, with the 12-decimal display values used across the app."""
    data = json.loads((MODEL_DIR / 'thresholds.json').read_text(encoding='utf-8'))
    assert data['model_sha256'] == CHAMPION_SHA256
    assert data['headline_budget'] == '0.05'
    for key, display in (('0.05', '0.300830880968'), ('0.01', '0.567526347484')):
        entry = data['budgets'][key]
        assert entry['threshold'] == model.threshold(float(key)) == FIXTURE['thresholds'][key]
        assert entry['threshold_display'] == display
        assert entry['calibration_feasible'] is True
    with pytest.raises(ValueError):
        model.threshold(0.02)  # only the two A3 budgets are served


# --- schema -----------------------------------------------------------------------------------------

def test_schema_has_exactly_the_26_model_fields(schema):
    """Same names as the model inputs, every key present, no protected or excluded field (OOS07)."""
    names = [f['name'] for f in schema['fields']]
    assert len(names) == len(set(names)) == schema['field_count'] == 26
    assert set(names) == set(RAW_FIELDS)
    assert not set(names) & set(PROTECTED_FIELDS + ('device_fraud_count', 'month'))
    sections = {s['id'] for s in schema['sections']}
    for field in schema['fields']:
        assert set(field) == FIELD_KEYS, field['name']
        assert field['section'] in sections
        assert field['label'] and field['help']


def test_schema_kinds_ranges_and_options(schema):
    """Numbers have a range, categories and binaries have options, and only the 6 BAF sentinel fields are nullable."""
    for field in schema['fields']:
        if field['kind'] in ('number', 'int'):
            assert field['min'] < field['max'] and field['step'] > 0 and field['options'] is None, field['name']
        elif field['kind'] == 'binary':
            assert [o['value'] for o in field['options']] == [1, 0], field['name']
        else:
            assert field['kind'] == 'category' and field['options'], field['name']
            assert all(isinstance(o['value'], str) for o in field['options'])
    nullable = {f['name'] for f in schema['fields'] if f['nullable']}
    assert nullable == MISSING_SENTINEL_COLUMNS
    categories = {f['name'] for f in schema['fields'] if f['kind'] == 'category'}
    assert categories == {'payment_type', 'housing_status', 'source', 'device_os'}


# --- scores against A2 ------------------------------------------------------------------------------

def test_a2_examples_score_exactly_as_the_a2_worker(model):
    """Both A2 example records get the A2 worker's score (12 decimals) and the same review flags."""
    assert len(FIXTURE['examples']) == 2
    for case in FIXTURE['examples']:
        score = score_records(model, [case['application']])[0]
        assert score == pytest.approx(case['a2_score'], abs=1e-12), case['source']
        for budget, flagged in case['a2_flagged'].items():
            assert bool(score >= model.threshold(float(budget))) is flagged


def test_null_and_baf_codes_give_the_same_score(model):
    """null and the old BAF codes (-1; any negative initial transfer) are the same missing value."""
    record = dict(FIXTURE['examples'][0]['application'])
    as_null = {**record, 'prev_address_months_count': None, 'bank_months_count': None,
               'intended_balcon_amount': None, 'session_length_in_minutes': None}
    as_codes = {**record, 'prev_address_months_count': -1, 'bank_months_count': -1,
                'intended_balcon_amount': -4.73, 'session_length_in_minutes': -1}
    scores = score_records(model, [as_null, as_codes])
    assert scores[0] == scores[1]
    features = build_features([as_null])
    assert int(features.loc[0, 'missing_numeric_count']) == 4
    assert int(features.loc[0, 'intended_balcon_amount_missing']) == 1


def test_one_record_equals_batch_and_extra_keys_are_ignored(model):
    """Scoring one record alone (API path) equals scoring it in a batch; protected keys change nothing."""
    records = [case['application'] for case in FIXTURE['examples']]
    batch = score_records(model, records)
    single = [score_records(model, [r])[0] for r in records]
    assert list(batch) == single
    with_protected = {**records[0], 'customer_age': 50, 'income': 0.9, 'employment_status': 'CA'}
    assert score_records(model, [with_protected])[0] == batch[0]
    assert 'customer_age' not in build_features([with_protected]).columns


def test_missing_field_is_rejected(model):
    """A record without all 26 fields is refused instead of being scored with gaps."""
    record = dict(FIXTURE['examples'][0]['application'])
    del record['device_os']
    with pytest.raises(ValueError, match='device_os'):
        score_records(model, [record])


def test_scores_are_bounded_and_scoring_is_fast(model):
    """Scores lie in [0, 1]; after a warm-up, one record scores far inside the 3 s NFR001 limit."""
    record = FIXTURE['examples'][0]['application']
    score_records(model, [record])  # warm-up
    timings = []
    for _ in range(20):
        started = time.perf_counter()
        score = score_records(model, [record])[0]
        timings.append(time.perf_counter() - started)
        assert 0.0 <= score <= 1.0 and math.isfinite(score)
    print(f'one-record scoring: median {np.median(timings) * 1000:.1f} ms, max {max(timings) * 1000:.1f} ms')
    assert max(timings) < 1.0


# --- real Base rows (skipped when Base.csv.zip is absent) --------------------------------------------

@needs_base
def test_base_rows_score_exactly_as_the_a2_worker(model, base):
    """Real Base rows (raw, with BAF -1 codes) get the A2 worker's scores and flags."""
    rows = FIXTURE['base_rows']['rows']
    records = base.loc[[r['row'] for r in rows], list(RAW_FIELDS)].to_dict('records')
    scores = score_records(model, records)
    expected = np.array([r['a2_score'] for r in rows])
    assert np.max(np.abs(scores - expected)) <= 1e-12
    for row, score in zip(rows, scores):
        for budget, flagged in row['a2_flagged'].items():
            assert bool(score >= model.threshold(float(budget))) is flagged


@needs_base
def test_a2_test_month_results_are_reproduced(model, base):
    """Scoring the A2 test sample (months 6-7) from raw rows gives the A2 report's confusion counts and PR-AUC."""
    verify = _script('verify_against_a2')
    test = verify.a2_test_sample(base)
    records = test[list(RAW_FIELDS)].to_dict('records')
    scores = score_records(model, records)
    y = test.fraud_bool.to_numpy()
    for budget, expected in FIXTURE['test_sample']['expected'].items():
        got = verify.measure(y, scores, model.threshold(float(budget)))
        assert {k: got[k] for k in ('tp', 'fp', 'fn', 'tn')} == {k: expected[k] for k in ('tp', 'fp', 'fn', 'tn')}
        assert got['pr_auc'] == pytest.approx(expected['pr_auc'], abs=1e-12)


@needs_base
def test_every_base_row_passes_the_schema(schema, base):
    """No genuine BAF row would be rejected by the schema ranges, options or nullable flags."""
    scan = _script('scan_field_ranges')
    assert scan.schema_problems(schema, scan.observed(base)) == []
