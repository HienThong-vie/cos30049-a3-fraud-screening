"""Build the aggregate chart data served by ``GET /api/stats/{chart}`` (task H03).

Writes three JSON files into ``backend/data/``:

* ``monthly.json``            chart 1: per month applications, frauds, fraud rate (%) and 95% Wilson CI.
* ``category_by_month.json``  chart 2: per feature, level and month, applications and frauds, so the
                              browser can sum any month range and recompute rates (requirement FR008).
* ``score_distribution.json`` chart 3: model-score histogram of the A2 test sample by class, plus the
                              counts flagged at each FPR budget threshold.

Only counts are written: no rows, no identifiers, no per-person values. ``Base.csv.zip`` is read in
memory and never extracted or copied. The sample behind chart 3 is the A2 test partition (months 6-7,
50,000 rows stratified by month and label, seed 44), the same definition as ``verify_against_a2.py``, so
its counts reconcile with the A2 report (TP 359 / FP 1,767 at the 5% budget).

Age, income and employment status are not offered as chart features (OOS07).

Usage (from ``backend/``)::

    python scripts/build_chart_data.py --base-zip ../../references/data/Base.csv.zip
    # or set BASE_CSV_ZIP instead of --base-zip

The output is deterministic apart from the ``generated_at`` date.
"""
from __future__ import annotations

import argparse
import datetime
import json
import math
import os
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))  # so ``model`` imports when run from any folder

from model.bundle import RAW_FIELDS, SERVED_BUDGETS, load_bundle, score_records  # noqa: E402

DATA_DIR = BACKEND / 'data'
SCRIPT = 'backend/scripts/build_chart_data.py'
DATASET = 'BAF Base (Jesus et al., 2022), 1,000,000 synthetic applications, CC BY-NC-SA 4.0'
VERSION = '1'
MONTHS = list(range(8))
DEV_MONTHS, TEST_MONTHS = [0, 5], [6, 7]
BIN_WIDTH = 0.025
N_BINS = 40
MAX_FILE_BYTES = 200 * 1024

# Chart 2 features: non-protected model inputs only (OOS07). kind is category, binary or ordinal.
FEATURES = [
    ('payment_type', 'Payment type', 'category'),
    ('housing_status', 'Housing status', 'category'),
    ('source', 'Application source', 'category'),
    ('device_os', 'Device operating system', 'category'),
    ('email_is_free', 'Free email domain', 'binary'),
    ('foreign_request', 'Foreign request', 'binary'),
    ('has_other_cards', 'Has other cards', 'binary'),
    ('keep_alive_session', 'Keep-alive session', 'binary'),
    ('phone_home_valid', 'Home phone valid', 'binary'),
    ('phone_mobile_valid', 'Mobile phone valid', 'binary'),
    ('proposed_credit_limit', 'Proposed credit limit', 'ordinal'),
]
BINARY_LABELS = {0: 'No', 1: 'Yes'}
FORBIDDEN = {'customer_age', 'income', 'employment_status', 'device_fraud_count', 'month'}


def wilson(frauds: float, n: float, z: float = 1.96) -> tuple[float, float]:
    """95% Wilson interval for a proportion, as a fraction (same formula as A2 ``eda.wilson_ci``)."""
    p = frauds / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return centre - half, centre + half


def read_base(zip_path: Path) -> pd.DataFrame:
    """Read Base.csv straight from the zip (never extracted to disk)."""
    with zipfile.ZipFile(zip_path) as archive:
        member = next(name for name in archive.namelist() if name.endswith('.csv'))
        with archive.open(member) as stream:
            return pd.read_csv(stream, low_memory=False)


def header(chart: str, source: str, sample: str, today: str) -> dict:
    """Metadata block shared by all files: what the numbers are and how they were made."""
    return {
        'chart': chart, 'version': VERSION, 'source': source, 'generated_at': today,
        'generated_from': {'script': SCRIPT, 'dataset': DATASET, 'sample': sample,
                           'contents': 'aggregate counts only; no rows or identifiers'},
    }


def build_monthly(base: pd.DataFrame, today: str) -> dict:
    """Chart 1: applications, frauds, rate (%) and Wilson CI per month 0-7."""
    grouped = base.groupby('month').fraud_bool.agg(['size', 'sum'])
    rows = []
    for month in MONTHS:
        n, frauds = int(grouped.loc[month, 'size']), int(grouped.loc[month, 'sum'])
        low, high = wilson(frauds, n)
        rows.append({'month': month, 'n': n, 'frauds': frauds, 'rate': round(frauds / n * 100, 6),
                     'ci_low': round(low * 100, 6), 'ci_high': round(high * 100, 6)})
    return {**header('monthly', 'BAF Base (Jesus et al., 2022), A2 EDA',
                     'all 1,000,000 applications, months 0-7', today),
            'unit': 'percent', 'ci': '95% Wilson', 'dev_months': DEV_MONTHS, 'test_months': TEST_MONTHS,
            'rows': rows}


def level_key(value) -> str:
    """Stable text key for a level (whole numbers lose the trailing .0)."""
    if isinstance(value, (float, np.floating)) and float(value).is_integer():
        return str(int(value))
    return str(value.item() if hasattr(value, 'item') else value)


def build_category(base: pd.DataFrame, today: str) -> dict:
    """Chart 2: per feature, per level, per month counts of applications and frauds."""
    features = []
    for name, label, kind in FEATURES:
        assert name not in FORBIDDEN, name
        table = base.groupby([name, 'month']).fraud_bool.agg(['size', 'sum'])
        levels = sorted(base[name].unique(), key=lambda v: str(v) if kind == 'category' else float(v))
        by_month = {}
        for level in levels:
            entries = []
            for month in MONTHS:
                if (level, month) in table.index:
                    n, frauds = int(table.loc[(level, month), 'size']), int(table.loc[(level, month), 'sum'])
                else:
                    n, frauds = 0, 0
                entries.append({'month': month, 'n': n, 'frauds': frauds})
            by_month[level_key(level)] = entries
        feature = {'name': name, 'label': label, 'kind': kind, 'levels': list(by_month), 'by_month': by_month}
        if kind == 'binary':
            feature['level_labels'] = {level_key(v): BINARY_LABELS[int(v)] for v in levels}
        features.append(feature)
    return {**header('category', 'BAF Base (Jesus et al., 2022), A2 EDA',
                     'all 1,000,000 applications, months 0-7', today),
            'unit': 'percent', 'months': MONTHS, 'default_months': DEV_MONTHS,
            'note': 'Sum n and frauds over the chosen months, then rate = frauds / n * 100.',
            'features': features}


def a2_test_sample(base: pd.DataFrame) -> pd.DataFrame:
    """The A2 test partition: months 6-7, 50,000 rows stratified by month and label, seed 44."""
    test = base[base.month.isin(TEST_MONTHS)]
    strata = test.month.astype(str) + '_' + test.fraud_bool.astype(str)
    sampled, _ = train_test_split(test, train_size=50000, random_state=44, stratify=strata)
    return sampled.sort_index()


def build_scores(base: pd.DataFrame, today: str) -> dict:
    """Chart 3: model-score histogram of the A2 test sample by class, and flagged counts per budget."""
    model = load_bundle()
    sample = a2_test_sample(base)
    records = [{k: (None if isinstance(v, float) and math.isnan(v) else v) for k, v in rec.items()}
               for rec in sample[list(RAW_FIELDS)].to_dict('records')]
    scores = score_records(model, records)
    y = sample.fraud_bool.to_numpy()
    edges = np.round(np.linspace(0, 1, N_BINS + 1), 6)
    # np.histogram puts a score of exactly 1.0 in the last bin, so no case is dropped.
    fraud_counts = np.histogram(scores[y == 1], bins=edges)[0]
    legit_counts = np.histogram(scores[y == 0], bins=edges)[0]
    thresholds = {}
    for budget in sorted(SERVED_BUDGETS, reverse=True):
        value = model.threshold(budget)
        flagged = scores >= value  # A2 rule: flag when score >= threshold
        tp, fp = int((flagged & (y == 1)).sum()), int((flagged & (y == 0)).sum())
        thresholds[f'{budget:.2f}'] = {'value': value, 'tp': tp, 'fp': fp, 'flagged': tp + fp,
                                       'recall': tp / int(y.sum()), 'fpr': fp / int((y == 0).sum())}
    return {**header('score_distribution',
                     'v4 champion (A2 feature_policy_v4) on the A2 test sample, months 6-7',
                     'A2 test partition: months 6-7, 50,000 rows stratified by month and label, seed 44 '
                     '(not all 205,011 rows of months 6-7); exploratory, test months were inspected in A2',
                     today),
            'sample_rows': int(len(sample)), 'fraud_rows': int(y.sum()), 'legit_rows': int((y == 0).sum()),
            'bin_width': BIN_WIDTH, 'bin_edges': edges.tolist(), 'y_scale': 'log',
            'classes': {'fraud': fraud_counts.tolist(), 'legit': legit_counts.tolist()},
            'thresholds': thresholds}


def write_json(name: str, payload: dict) -> None:
    """Write one file (compact, UTF-8) and refuse to exceed the 200 KB limit."""
    text = json.dumps(payload, separators=(',', ':'), ensure_ascii=False) + '\n'
    size = len(text.encode('utf-8'))
    if size > MAX_FILE_BYTES:
        raise SystemExit(f'{name} is {size} bytes, over the {MAX_FILE_BYTES} byte limit')
    (DATA_DIR / name).write_text(text, encoding='utf-8')
    print(f'wrote data/{name}: {size / 1024:.1f} KB')


def main() -> int:
    """Read Base in memory, build the three files and print a short summary."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--base-zip', type=Path, default=os.environ.get('BASE_CSV_ZIP'),
                        help='path to Base.csv.zip (or set BASE_CSV_ZIP)')
    args = parser.parse_args()
    if not args.base_zip:
        parser.error('give --base-zip or set BASE_CSV_ZIP')
    today = datetime.date.today().isoformat()
    base = read_base(Path(args.base_zip))
    write_json('monthly.json', build_monthly(base, today))
    write_json('category_by_month.json', build_category(base, today))
    scores = build_scores(base, today)
    write_json('score_distribution.json', scores)
    for budget, t in scores['thresholds'].items():
        print(f'budget {budget}: threshold {t["value"]:.12f}  TP {t["tp"]}  FP {t["fp"]}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
