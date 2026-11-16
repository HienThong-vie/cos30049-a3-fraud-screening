"""Scan BAF Base.csv for the observed range of each model field and check schema.json against it.

The ``min``/``max`` and ``options`` in ``model/schema.json`` come from this scan: observed values over all
1,000,000 Base rows after the A2 missing-value cleaning, rounded outward to a whole number. The script also
confirms that every real Base row, sent in API form (missing values as null), passes the schema, so the
form never rejects a genuine BAF application.

The CSV is read from its zip in memory and never written anywhere.

Usage (from ``backend/``)::

    python scripts/scan_field_ranges.py --base-zip <path>/Base.csv.zip
"""
from __future__ import annotations

import argparse
import json
import sys
import zipfile
from pathlib import Path

import pandas as pd

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))  # so ``model`` imports when the script is run from any folder

from model.bundle import RAW_FIELDS  # noqa: E402
from model.vendor.ai4cyber.data import replace_missing_sentinels  # noqa: E402

SCHEMA_PATH = BACKEND / 'model' / 'schema.json'


def read_base(zip_path: Path) -> pd.DataFrame:
    """Read Base.csv from its zip archive into memory."""
    with zipfile.ZipFile(zip_path) as archive:
        member = next(n for n in archive.namelist() if n.endswith('.csv'))
        with archive.open(member) as stream:
            return pd.read_csv(stream, low_memory=False)


def observed(base: pd.DataFrame) -> dict[str, dict]:
    """Per-field facts after sentinel cleaning: min, max, missing count, whole-number flag, levels."""
    cleaned = replace_missing_sentinels(base[list(RAW_FIELDS)])
    facts = {}
    for name in RAW_FIELDS:
        column = cleaned[name]
        if pd.api.types.is_numeric_dtype(column):
            values = column.dropna()
            facts[name] = dict(min=float(values.min()), max=float(values.max()), missing=int(column.isna().sum()),
                               whole=bool((values % 1 == 0).all()))
        else:
            facts[name] = dict(levels=sorted(column.dropna().unique().tolist()), missing=int(column.isna().sum()))
    return facts


def schema_problems(schema: dict, facts: dict[str, dict]) -> list[str]:
    """Ways in which real Base rows would fail the schema (empty list means every row passes)."""
    problems = []
    fields = {f['name']: f for f in schema['fields']}
    if set(fields) != set(RAW_FIELDS):
        problems.append('schema fields differ from the 26 model inputs')
    for name, fact in facts.items():
        field = fields.get(name)
        if field is None:
            continue
        if fact['missing'] and not field['nullable']:
            problems.append(f'{name}: {fact["missing"]} rows are missing but the field is not nullable')
        if 'levels' in fact:
            allowed = {o['value'] for o in field['options'] or []}
            if set(fact['levels']) != allowed:
                problems.append(f'{name}: options {sorted(allowed)} differ from data levels {fact["levels"]}')
        elif field['kind'] == 'binary':
            allowed = {o['value'] for o in field['options']}
            if not {fact['min'], fact['max']} <= allowed:
                problems.append(f'{name}: binary values outside {sorted(allowed)}')
        else:
            if fact['min'] < field['min'] or fact['max'] > field['max']:
                problems.append(f'{name}: data {fact["min"]}..{fact["max"]} outside schema {field["min"]}..{field["max"]}')
            if field['kind'] == 'int' and not fact['whole']:
                problems.append(f'{name}: kind int but the data has decimals')
    return problems


def main() -> int:
    """Print the observed ranges and any schema problems; exit 1 if there are problems."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--base-zip', type=Path, required=True)
    args = parser.parse_args()
    base = read_base(args.base_zip)
    facts = observed(base)
    print(f'rows {len(base)}, months {sorted(base.month.unique().tolist())}')
    print('| Field | observed min | observed max | missing rows | levels |\n|---|---|---|---|---|')
    for name, fact in facts.items():
        print(f'| {name} | {fact.get("min", "")} | {fact.get("max", "")} | {fact["missing"]} | {" ".join(fact.get("levels", []))} |')
    problems = schema_problems(json.loads(SCHEMA_PATH.read_text(encoding='utf-8')), facts)
    print('\nschema check:', 'PASS' if not problems else 'FAIL')
    for problem in problems:
        print(' -', problem)
    return 1 if problems else 0


if __name__ == '__main__':
    raise SystemExit(main())
