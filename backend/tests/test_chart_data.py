"""Checks that the committed chart JSON in ``backend/data/`` reconciles with the A2 sources (task H03).

Three groups of tests:

* always-on (run in CI): structure, size, aggregate-only content, internal consistency and the A2 figures
  quoted in the A2 report (794,989 applications / 8,151 frauds in months 0-5; TP 359 / FP 1,767 at the 5%
  budget; 702 frauds in the 50,000-row test sample);
* reference tests: compare with ``references/a2/chart_data.json`` and ``tables/*.csv``; skipped when the
  references folder is not present (it is not part of the submitted code);
* rebuild test: recompute the monthly and category files from ``Base.csv.zip``; skipped when it is absent.
"""
import csv
import json
import math
import os
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
DATA = BACKEND / 'data'
# Why a search: the clone sits at assignment-3/app, but older task worktrees sat one level deeper, so the
# references folder is the nearest ancestor that has one (absent on CI and in the submitted zip).
REFERENCES = next(
    (parent / 'references' for parent in BACKEND.parents if (parent / 'references' / 'a2').is_dir()),
    BACKEND.parent / 'references',
)
A2_CHART_DATA = REFERENCES / 'a2' / 'chart_data.json'
A2_MONTHLY_CSV = REFERENCES / 'a2' / 'tables' / 'eda_monthly.csv'
BASE_ZIP = Path(os.environ.get('BASE_CSV_ZIP') or REFERENCES / 'data' / 'Base.csv.zip')

FILES = ('monthly.json', 'category_by_month.json', 'score_distribution.json')
PROTECTED = {'customer_age', 'income', 'employment_status'}


def load(name: str) -> dict:
    """Parse one committed chart file."""
    return json.loads((DATA / name).read_text(encoding='utf-8'))


def month_sum(entries: list[dict], months: range = range(6)) -> tuple[int, int]:
    """Sum applications and frauds over a month range for one level."""
    picked = [e for e in entries if e['month'] in months]
    return sum(e['n'] for e in picked), sum(e['frauds'] for e in picked)


# ---------------------------------------------------------------- always-on checks

@pytest.mark.parametrize('name', FILES)
def test_file_has_metadata_and_is_small(name):
    path = DATA / name
    assert path.stat().st_size < 200 * 1024
    payload = load(name)
    for key in ('chart', 'version', 'source', 'generated_at', 'generated_from'):
        assert payload[key]
    meta = payload['generated_from']
    assert meta['script'].endswith('build_chart_data.py') and meta['dataset'] and meta['sample']
    assert 'no rows' in meta['contents']


@pytest.mark.parametrize('name', FILES)
def test_no_protected_fields_or_row_data(name):
    text = (DATA / name).read_text(encoding='utf-8')
    for field in PROTECTED:
        assert field not in text
    assert 'fraud_bool' not in text


def test_monthly_matches_a2_report_totals():
    rows = load('monthly.json')['rows']
    assert [r['month'] for r in rows] == list(range(8))
    dev = [r for r in rows if r['month'] <= 5]
    test = [r for r in rows if r['month'] >= 6]
    assert (sum(r['n'] for r in dev), sum(r['frauds'] for r in dev)) == (794_989, 8_151)
    assert (sum(r['n'] for r in test), sum(r['frauds'] for r in test)) == (205_011, 2_878)
    assert rows[0]['n'] == 132_440 and rows[0]['rate'] == pytest.approx(1.1326, abs=5e-5)
    for r in rows:
        assert r['rate'] == pytest.approx(r['frauds'] / r['n'] * 100, abs=1e-5)
        assert r['ci_low'] < r['rate'] < r['ci_high']


def test_category_files_cover_chart_2_features_only():
    features = load('category_by_month.json')['features']
    names = [f['name'] for f in features]
    assert len(names) == 11 and 'payment_type' in names and 'proposed_credit_limit' in names
    assert not PROTECTED & set(names)


def test_category_every_feature_sums_to_monthly_totals():
    monthly = {r['month']: (r['n'], r['frauds']) for r in load('monthly.json')['rows']}
    for feature in load('category_by_month.json')['features']:
        assert list(feature['by_month']) == feature['levels']
        for month in range(8):
            n = sum(e['n'] for level in feature['by_month'].values() for e in level if e['month'] == month)
            frauds = sum(e['frauds'] for level in feature['by_month'].values() for e in level if e['month'] == month)
            assert (n, frauds) == monthly[month], (feature['name'], month)
        assert all(len(level) == 8 for level in feature['by_month'].values())


def test_score_distribution_counts_and_thresholds_match_a2_report():
    dist = load('score_distribution.json')
    assert dist['sample_rows'] == 50_000 and dist['fraud_rows'] == 702 and dist['legit_rows'] == 49_298
    assert len(dist['bin_edges']) == len(dist['classes']['fraud']) + 1 == 41
    assert dist['bin_edges'][0] == 0 and dist['bin_edges'][-1] == 1
    fraud, legit = dist['classes']['fraud'], dist['classes']['legit']
    assert sum(fraud) == 702 and sum(legit) == 49_298 and sum(fraud) + sum(legit) == 50_000
    five, one = dist['thresholds']['0.05'], dist['thresholds']['0.01']
    assert five['value'] == pytest.approx(0.300830880968, abs=1e-12)
    assert one['value'] == pytest.approx(0.567526347484, abs=1e-12)
    assert (five['tp'], five['fp']) == (359, 1_767)
    assert (one['tp'], one['fp']) == (153, 305)
    assert five['recall'] == pytest.approx(0.5114, abs=5e-5) and five['fpr'] == pytest.approx(0.03584, abs=5e-6)
    assert one['recall'] == pytest.approx(0.2179, abs=5e-5) and one['fpr'] == pytest.approx(0.00619, abs=5e-6)


def test_bins_at_or_above_threshold_bracket_the_flagged_counts():
    """Whole bins above the threshold bin can never exceed the exact flagged count (the threshold bin splits)."""
    dist = load('score_distribution.json')
    edges = dist['bin_edges']
    for t in dist['thresholds'].values():
        first_full = next(i for i, e in enumerate(edges) if e >= t['value'])
        whole_fraud = sum(dist['classes']['fraud'][first_full:])
        whole_legit = sum(dist['classes']['legit'][first_full:])
        split = max(i for i, e in enumerate(edges) if e < t['value'])
        assert whole_fraud <= t['tp'] <= whole_fraud + dist['classes']['fraud'][split]
        assert whole_legit <= t['fp'] <= whole_legit + dist['classes']['legit'][split]


# ---------------------------------------------------------------- reference checks (skip without references/)

needs_references = pytest.mark.skipif(not A2_CHART_DATA.exists(), reason='references/a2 not available')


@needs_references
def test_monthly_equals_a2_chart_data_and_table():
    ours = load('monthly.json')['rows']
    a2 = json.loads(A2_CHART_DATA.read_text())['monthly']
    assert len(ours) == len(a2) == 8
    for mine, ref in zip(ours, a2):
        assert (mine['month'], mine['n'], mine['frauds']) == (ref['month'], ref['n'], ref['frauds'])
        for key in ('rate', 'ci_low', 'ci_high'):
            assert mine[key] == pytest.approx(ref[key], abs=1e-5)
    with A2_MONTHLY_CSV.open() as handle:
        for mine, ref in zip(ours, csv.DictReader(handle)):
            assert (mine['n'], mine['frauds']) == (int(ref['n']), int(ref['frauds']))
            assert mine['rate'] == pytest.approx(float(ref['rate']), abs=1e-5)


@needs_references
def test_category_months_0_to_5_equal_a2_tables():
    a2 = json.loads(A2_CHART_DATA.read_text())
    features = {f['name']: f for f in load('category_by_month.json')['features']}
    checked = 0
    for row in a2['category_levels']:
        if row['feature'] in features:  # employment_status is deliberately not offered
            n, frauds = month_sum(features[row['feature']]['by_month'][str(row['level'])])
            assert (n, frauds) == (row['n'], row['frauds']), row
            checked += 1
    for row in a2['binary_flags']:
        n, frauds = month_sum(features[row['flag']]['by_month'][str(int(row['value']))])
        assert (n, frauds) == (row['n'], row['frauds']), row
        checked += 1
    for row in a2['ordinal']:
        if row['feature'] == 'proposed_credit_limit':
            n, frauds = month_sum(features['proposed_credit_limit']['by_month'][str(int(row['value']))])
            assert (n, frauds) == (row['n'], row['frauds']), row
            checked += 1
    assert checked >= 30


# ---------------------------------------------------------------- rebuild check (skip without Base)

@pytest.mark.skipif(not BASE_ZIP.is_file(), reason='Base.csv.zip not available')
def test_committed_monthly_and_category_match_a_rebuild_from_base():
    import sys
    sys.path.insert(0, str(BACKEND / 'scripts'))
    import build_chart_data as build

    base = build.read_base(BASE_ZIP)
    today = load('monthly.json')['generated_at']
    assert build.build_monthly(base, today) == load('monthly.json')
    assert build.build_category(base, today) == load('category_by_month.json')
    assert math.isclose(sum(r['n'] for r in load('monthly.json')['rows']), len(base))
