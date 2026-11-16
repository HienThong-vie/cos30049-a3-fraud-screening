"""Check that the A3 model package scores exactly like the A2 code, and record the reference scores.

What it does
------------
1. Confirms the packaged ``champion.joblib`` is byte-identical to the A2 file and has the frozen SHA-256.
2. Scores the two A2 example records (``examples/baf.json`` and ``feature_policy_v4/example.json``) and a
   sample of real Base rows two ways:
   - **A2 path**: the A2 ``ai4cyber.replace_missing_sentinels`` and ``upgrade_support.baf_features``
     build the 60 features, then the unmodified A2 ``utils/worker.py`` scores them in its own process
     (the A2 worker cannot take the 26 raw fields directly: the v4 bundle has no ``raw_feature_columns``);
   - **A3 path**: ``model.bundle.score_records`` on the 26 raw fields, both batched and one record at a
     time, and with missing values sent as ``null`` (API form) and as the BAF ``-1`` codes.
   Every score must match to 12 decimals, and so must every review flag at both budgets.
3. Rebuilds the A2 test sample (months 6-7, 50,000 rows, stratified by month and label, seed 44, as in
   ``ai4cyber.data.make_temporal_data``), scores it with the A3 path and compares the confusion counts,
   PR-AUC and ROC-AUC with ``feature_policy_v4/report.json`` and the age-group false positives with
   ``final_evidence/fairness_age.json``.
4. Writes ``tests/fixtures/a2_reference_scores.json``: example inputs (already public in the A2 repo) with
   their A2 scores, and Base row numbers with their A2 scores. No Base field values are written.

Base.csv is read from its zip in memory only; it is never extracted or copied.

Usage (from ``backend/``)::

    python scripts/verify_against_a2.py --a2-root <A2 checkout>/baf/experiment_suite \
        --base-zip <path>/Base.csv.zip
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import time
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, confusion_matrix, roc_auc_score
from sklearn.model_selection import train_test_split

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))  # so ``model`` imports when the script is run from any folder

from model.bundle import (  # noqa: E402
    CHAMPION_PATH, CHAMPION_SHA256, RAW_FIELDS, file_sha256, load_bundle, score_records,
)
from model.vendor.ai4cyber.constants import ALL_NEGATIVE_MISSING_COLUMNS, MISSING_SENTINEL_COLUMNS  # noqa: E402

FIXTURE = BACKEND / 'tests' / 'fixtures' / 'a2_reference_scores.json'
BUDGETS = ('0.05', '0.01')

# Runs inside a separate process with only the A2 packages on the path, so the A2 modules and the
# vendored copies (same names) never meet in one interpreter.
A2_ENGINEER = r'''
import json, sys
import pandas as pd
from ai4cyber.data import replace_missing_sentinels
from upgrade_support import baf_features
raw = pd.DataFrame(json.load(sys.stdin))
out = baf_features(replace_missing_sentinels(raw))
records = [{k: (None if isinstance(v, float) and v != v else v) for k, v in row.items()}
           for row in out.to_dict('records')]
print(json.dumps(records))
'''


def a2_env(a2_root: Path) -> dict:
    """Environment the A2 runtime gave its worker: the BAF pipeline package and the training modules."""
    paths = [a2_root / 'pipelines' / 'baf' / 'src', a2_root / 'pipelines' / 'baf', a2_root / 'training_model']
    return dict(os.environ, PYTHONPATH=os.pathsep.join(str(p) for p in paths))


def run(arguments: list[str], payload, env: dict, cwd: Path) -> object:
    """Run a Python process, send JSON on stdin and return the parsed JSON it prints."""
    result = subprocess.run([sys.executable, *arguments], input=json.dumps(payload), text=True,
                            capture_output=True, env=env, cwd=cwd)
    if result.returncode:
        raise RuntimeError(result.stderr[-3000:])
    return json.loads(result.stdout)


def a2_scores(a2_root: Path, records: list[dict], engineered: bool = False) -> dict[str, list[dict]]:
    """Score records with the A2 code: A2 feature engineering (unless already done), then the A2 worker."""
    env = a2_env(a2_root)
    cwd = a2_root / 'pipelines' / 'baf'
    features = records if engineered else run(['-c', A2_ENGINEER], records, env, cwd)
    worker = str(a2_root / 'utils' / 'worker.py')
    return {b: run([worker, 'baf', 'selected', b, 'point', 'none'], features, env, cwd) for b in BUDGETS}


def to_python(value):
    """JSON-safe Python value from a pandas cell (NaN becomes None)."""
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        return None if math.isnan(value) else float(value)
    return value


def api_form(record: dict) -> dict:
    """The record as the A3 API receives it: BAF missing-value codes replaced by null."""
    out = dict(record)
    for name in MISSING_SENTINEL_COLUMNS:
        value = out[name]
        if value is not None and (value < 0 if name in ALL_NEGATIVE_MISSING_COLUMNS else value == -1):
            out[name] = None
    return out


def pick_rows(base: pd.DataFrame, count: int, seed: int) -> list[int]:
    """Seeded random rows plus rows that exercise every category level and every missing-value field."""
    rng = np.random.default_rng(seed)
    chosen = set(rng.choice(len(base), size=count, replace=False).tolist())
    frauds = np.flatnonzero(base.fraud_bool.to_numpy() == 1)
    chosen |= set(rng.choice(frauds, size=max(count // 5, 1), replace=False).tolist())
    for column in ('payment_type', 'housing_status', 'source', 'device_os'):
        for level in sorted(base[column].unique()):
            chosen.add(int(np.flatnonzero(base[column].to_numpy() == level)[0]))
    for column in sorted(MISSING_SENTINEL_COLUMNS):
        mask = base[column] < 0 if column in ALL_NEGATIVE_MISSING_COLUMNS else base[column] == -1
        chosen.add(int(np.flatnonzero(mask.to_numpy())[0]))
    chosen.add(int(np.flatnonzero((base.velocity_6h < 0).to_numpy())[0]))  # legitimate negative value
    chosen.add(int(np.flatnonzero((base.credit_risk_score < 0).to_numpy())[0]))
    return sorted(chosen)


def a2_test_sample(base: pd.DataFrame) -> pd.DataFrame:
    """The A2 test partition: months 6-7, 50,000 rows stratified by month and label, seed 42 + 2."""
    test = base[base.month.isin([6, 7])]
    strata = test.month.astype(str) + '_' + test.fraud_bool.astype(str)
    sampled, _ = train_test_split(test, train_size=50000, random_state=44, stratify=strata)
    return sampled.sort_index()


def measure(y, scores, threshold) -> dict:
    """The A2 metrics for one threshold (flag when score >= threshold)."""
    tn, fp, fn, tp = confusion_matrix(y, scores >= threshold, labels=[0, 1]).ravel()
    return dict(tp=int(tp), fp=int(fp), fn=int(fn), tn=int(tn),
                recall=tp / max(tp + fn, 1), fpr=fp / max(fp + tn, 1), precision=tp / max(tp + fp, 1),
                pr_auc=float(average_precision_score(y, scores)), roc_auc=float(roc_auc_score(y, scores)))


def main() -> int:
    """Run every check, print a summary table and write the reference-score fixture."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--a2-root', type=Path, required=True, help='A2 baf/experiment_suite folder')
    parser.add_argument('--base-zip', type=Path, required=True, help='Base.csv.zip (read in memory)')
    parser.add_argument('--rows', type=int, default=200, help='random Base rows to compare')
    parser.add_argument('--seed', type=int, default=20261116)
    parser.add_argument('--no-fixture', action='store_true', help='do not rewrite the fixture file')
    args = parser.parse_args()
    a2_root = args.a2_root.resolve()
    failures = []

    # 1. Same file as A2.
    a2_champion = a2_root / 'evaluation' / 'baf' / 'feature_policy_v4' / 'champion.joblib'
    same_bytes = a2_champion.read_bytes() == CHAMPION_PATH.read_bytes()
    sha = file_sha256(CHAMPION_PATH)
    print(f'champion sha256 {sha}  frozen={sha == CHAMPION_SHA256}  identical_to_A2={same_bytes}')
    if sha != CHAMPION_SHA256 or not same_bytes:
        failures.append('champion file')

    started = time.perf_counter()
    model = load_bundle()
    print(f'load_bundle: {time.perf_counter() - started:.3f} s')

    # 2a. A2 example records.
    examples = []
    raw_example = json.loads((a2_root / 'examples' / 'baf.json').read_text())
    engineered_example = json.loads((a2_root / 'evaluation/baf/feature_policy_v4/example.json').read_text())
    cases = [('examples/baf.json', raw_example, a2_scores(a2_root, raw_example)),
             ('evaluation/baf/feature_policy_v4/example.json',
              [{k: r[k] for k in RAW_FIELDS} for r in engineered_example],
              a2_scores(a2_root, engineered_example, engineered=True))]
    print('\n| Case | A2 worker score | A3 score | abs diff | flag 5% (A2/A3) | flag 1% (A2/A3) |')
    print('|---|---|---|---|---|---|')
    for name, records, a2 in cases:
        ours = score_records(model, records)
        for i, record in enumerate(records):
            ref = a2['0.05'][i]['score']
            diff = abs(ref - ours[i])
            flags = {b: (a2[b][i]['flagged'], bool(ours[i] >= model.threshold(float(b)))) for b in BUDGETS}
            print(f'| {name} | {ref:.12f} | {ours[i]:.12f} | {diff:.1e} | {flags["0.05"][0]}/{flags["0.05"][1]} '
                  f'| {flags["0.01"][0]}/{flags["0.01"][1]} |')
            if diff > 1e-12 or any(a != b for a, b in flags.values()):
                failures.append(name)
            examples.append(dict(source=f'A2 repo baf/experiment_suite/{name}', application=record,
                                 a2_score=ref, a2_flagged={b: a2[b][i]['flagged'] for b in BUDGETS}))

    # 2b. Real Base rows, read in memory.
    with zipfile.ZipFile(args.base_zip) as archive:
        member = next(n for n in archive.namelist() if n.endswith('.csv'))
        with archive.open(member) as stream:
            base = pd.read_csv(stream, low_memory=False)
    rows = pick_rows(base, args.rows, args.seed)
    raw_records = [{k: to_python(v) for k, v in rec.items()} for rec in base.loc[rows, list(RAW_FIELDS)].to_dict('records')]
    a2 = a2_scores(a2_root, raw_records)
    a2_005 = np.array([r['score'] for r in a2['0.05']])
    api_records = [api_form(r) for r in raw_records]
    batch_raw = score_records(model, raw_records)
    batch_api = score_records(model, api_records)
    timings, single = [], []
    for record in api_records:
        started = time.perf_counter()
        single.append(score_records(model, [record])[0])
        timings.append(time.perf_counter() - started)
    single = np.array(single)
    flag_mismatch = sum(a2[b][i]['flagged'] != bool(batch_api[i] >= model.threshold(float(b)))
                        for b in BUDGETS for i in range(len(rows)))
    worst = {name: float(np.max(np.abs(a2_005 - values)))
             for name, values in [('batch, -1 codes', batch_raw), ('batch, null', batch_api), ('one by one, null', single)]}
    print(f'\nBase rows compared: {len(rows)} (incl. {int(base.fraud_bool.iloc[rows].sum())} fraud), '
          f'months {sorted(base.month.iloc[rows].unique().tolist())}')
    print('| A3 variant | max abs diff vs A2 worker |\n|---|---|')
    for name, value in worst.items():
        print(f'| {name} | {value:.1e} |')
    print(f'review-flag mismatches (both budgets): {flag_mismatch}')
    print(f'one-record latency: median {np.median(timings) * 1000:.1f} ms, max {np.max(timings) * 1000:.1f} ms')
    if max(worst.values()) > 1e-12 or flag_mismatch:
        failures.append('base rows')

    # 3. A2 test-month results reproduced from raw rows.
    test = a2_test_sample(base)
    started = time.perf_counter()
    test_records = [{k: to_python(v) for k, v in rec.items()} for rec in test[list(RAW_FIELDS)].to_dict('records')]
    test_scores = score_records(model, test_records)
    print(f'\nTest months 6-7 sample: {len(test)} rows, {int(test.fraud_bool.sum())} fraud, '
          f'scored in {time.perf_counter() - started:.1f} s')
    report = json.loads((a2_root / 'evaluation/baf/feature_policy_v4/report.json').read_text())
    champion_row = next(r for r in report['models'] if r['model'] == 'catboost')
    fairness = json.loads((a2_root / 'evaluation/baf/final_evidence/fairness_age.json').read_text())
    y = test.fraud_bool.to_numpy()
    legit, older = y == 0, test.customer_age.to_numpy() >= 50  # age is used for this check only
    print('| Budget | Metric | A2 report.json | A3 package | match |\n|---|---|---|---|---|')
    for b in BUDGETS:
        threshold = model.threshold(float(b))
        ours = measure(y, test_scores, threshold)
        reference = champion_row['test_policies'][f'point|{b}|none']
        for key in ('tp', 'fp', 'fn', 'tn', 'recall', 'fpr', 'precision', 'pr_auc', 'roc_auc'):
            ok = abs(float(ours[key]) - float(reference[key])) <= 1e-12
            print(f'| {b} | {key} | {reference[key]} | {ours[key]} | {ok} |')
            if not ok:
                failures.append(f'test {b} {key}')
        flags = test_scores >= threshold
        for group, mask in (('age>=50', older), ('age<50', ~older)):
            expected = next(g for g in fairness['groups'] if g['age_group'] == group and str(g['fpr_budget']) == b)
            got = dict(false_positives=int((flags & legit & mask).sum()), legitimate_rows=int((legit & mask).sum()))
            ok = got['false_positives'] == expected['false_positives'] and got['legitimate_rows'] == expected['legitimate_rows']
            print(f'| {b} | FP {group} | {expected["false_positives"]}/{expected["legitimate_rows"]} '
                  f'| {got["false_positives"]}/{got["legitimate_rows"]} | {ok} |')
            if not ok:
                failures.append(f'fairness {b} {group}')

    # 4. Fixture for the always-on tests (row numbers and scores only; no Base values).
    if not args.no_fixture:
        fixture = dict(
            description='Scores produced by the unmodified A2 worker (utils/worker.py, variant selected, point '
                        'policy) after A2 feature engineering. Generated by scripts/verify_against_a2.py.',
            champion_sha256=CHAMPION_SHA256, prediction_decimals=model.prediction_decimals,
            thresholds={b: model.threshold(float(b)) for b in BUDGETS},
            examples=examples,
            base_rows=dict(source='references/data/Base.csv.zip (BAF Base.csv, 1,000,000 rows); row = 0-based data row',
                           rows=[dict(row=int(r), a2_score=float(s), a2_flagged={b: a2[b][i]['flagged'] for b in BUDGETS})
                                 for i, (r, s) in enumerate(zip(rows, a2_005))]),
            test_sample=dict(rows=len(test), seed=44, months=[6, 7],
                             expected={b: {k: champion_row['test_policies'][f'point|{b}|none'][k]
                                           for k in ('tp', 'fp', 'fn', 'tn', 'pr_auc')} for b in BUDGETS}),
        )
        FIXTURE.parent.mkdir(parents=True, exist_ok=True)
        FIXTURE.write_text(json.dumps(fixture, indent=1) + '\n', encoding='utf-8')
        print(f'\nwrote {FIXTURE.relative_to(BACKEND)}')

    print('\nRESULT:', 'PASS' if not failures else 'FAIL ' + ', '.join(failures))
    return 0 if not failures else 1


if __name__ == '__main__':
    raise SystemExit(main())
