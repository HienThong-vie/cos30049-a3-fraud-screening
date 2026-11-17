"""Build ``tests/fixtures/reference_cases.json``: 10 valid and 10 invalid predict requests (task H02).

Valid cases are synthetic. Each is written by hand from round values inside the ``schema.json`` ranges,
mixing typical values with the observed minimum and maximum of each field; none is a copy of a BAF Base
row (the script checks this when ``--base-zip`` is given). Their expected model scores come from the
frozen champion through ``model.bundle.score_records``, the path already checked against the A2 worker in
H01, and the labels follow the A2 rule (``score >= threshold`` means "Needs review").

Invalid cases each change one thing in a valid request, and record the expected 422 error location and
type. ``model.validation.validate_request`` must reject each one exactly there; the script stops if not.

Usage (from ``backend/``)::

    python scripts/build_reference_cases.py [--base-zip <path>/Base.csv.zip]
"""
from __future__ import annotations

import argparse
import copy
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))  # so ``model`` imports when the script is run from any folder

from model.bundle import CATEGORY_FIELDS, RAW_FIELDS, load_bundle, score_records  # noqa: E402
from model.validation import validate_request  # noqa: E402

FIXTURE = BACKEND / 'tests' / 'fixtures' / 'reference_cases.json'
NEEDS_REVIEW = 'Needs review'
BELOW = 'Below review threshold'

# A typical low-risk application; most valid cases start from it and change a few fields.
TYPICAL = {
    'name_email_similarity': 0.62, 'prev_address_months_count': None, 'current_address_months_count': 48,
    'days_since_request': 0.02, 'intended_balcon_amount': None, 'payment_type': 'AB', 'zip_count_4w': 1200,
    'velocity_6h': 5200.0, 'velocity_24h': 4800.0, 'velocity_4w': 4900.0, 'bank_branch_count_8w': 8,
    'date_of_birth_distinct_emails_4w': 9, 'credit_risk_score': 120, 'email_is_free': 0,
    'housing_status': 'BC', 'phone_home_valid': 1, 'phone_mobile_valid': 1, 'bank_months_count': 12,
    'has_other_cards': 0, 'proposed_credit_limit': 500, 'foreign_request': 0, 'source': 'INTERNET',
    'session_length_in_minutes': 6.5, 'device_os': 'linux', 'keep_alive_session': 1,
    'device_distinct_emails_8w': 1,
}

# (id, purpose, changes to TYPICAL). Together the ten cases use every category level, set each nullable
# field to null at least once, and put most numeric fields at their schema minimum or maximum somewhere.
VALID_SPECS = [
    ('V01', 'Typical low-risk application; previous address, transfer amount and bank months not recorded.',
     {}),
    ('V02', 'High-risk profile: low name-email match, housing BA, Windows, no keep-alive, high limit.',
     dict(name_email_similarity=0.05, housing_status='BA', device_os='windows', keep_alive_session=0,
          credit_risk_score=280, proposed_credit_limit=2000, phone_home_valid=0, current_address_months_count=200,
          date_of_birth_distinct_emails_4w=2, payment_type='AC', email_is_free=1, device_distinct_emails_8w=2)),
    ('V03', 'All six nullable fields null; telephone-app channel and payment plan AA.',
     dict(prev_address_months_count=None, current_address_months_count=None, intended_balcon_amount=None,
          bank_months_count=None, session_length_in_minutes=None, device_distinct_emails_8w=None,
          source='TELEAPP', payment_type='AA', housing_status='BB', device_os='macintosh')),
    ('V04', 'Every field that has a range at its schema minimum.',
     dict(name_email_similarity=0, prev_address_months_count=5, current_address_months_count=0,
          days_since_request=0, intended_balcon_amount=0, zip_count_4w=1, velocity_6h=-171, velocity_24h=1300,
          velocity_4w=2825, bank_branch_count_8w=0, date_of_birth_distinct_emails_4w=0, credit_risk_score=-170,
          bank_months_count=1, proposed_credit_limit=190, session_length_in_minutes=0,
          device_distinct_emails_8w=0, housing_status='BD', payment_type='AD', device_os='x11')),
    ('V05', 'Every field that has a range at its schema maximum.',
     dict(name_email_similarity=1, prev_address_months_count=383, current_address_months_count=428,
          days_since_request=79, intended_balcon_amount=113, zip_count_4w=6700, velocity_6h=16716,
          velocity_24h=9507, velocity_4w=6995, bank_branch_count_8w=2385, date_of_birth_distinct_emails_4w=39,
          credit_risk_score=389, bank_months_count=32, proposed_credit_limit=2100, session_length_in_minutes=86,
          device_distinct_emails_8w=2, housing_status='BE', payment_type='AE', device_os='other',
          email_is_free=1, phone_home_valid=0, phone_mobile_valid=0, has_other_cards=1, foreign_request=1,
          keep_alive_session=0)),
    ('V06', 'Moderate-risk profile near the 5% threshold: housing BA, free email, short address history.',
     dict(name_email_similarity=0.18, housing_status='BA', email_is_free=1, phone_home_valid=0,
          current_address_months_count=10, credit_risk_score=200, proposed_credit_limit=1500,
          keep_alive_session=0, device_os='windows', payment_type='AC')),
    ('V07', 'Established customer: other cards, long address history, previous address recorded.',
     dict(prev_address_months_count=60, current_address_months_count=150, has_other_cards=1,
          bank_months_count=28, intended_balcon_amount=45.5, housing_status='BF', name_email_similarity=0.91,
          device_os='macintosh', payment_type='AA', proposed_credit_limit=200)),
    ('V08', 'Foreign request on Windows, housing BG, transfer amount recorded.',
     dict(foreign_request=1, device_os='windows', housing_status='BG', intended_balcon_amount=12.75,
          payment_type='AB', velocity_6h=9000.0, session_length_in_minutes=25.0)),
    ('V09', 'Several e-mails for one device and date of birth; previous-bank months not recorded.',
     dict(device_distinct_emails_8w=2, date_of_birth_distinct_emails_4w=3, email_is_free=1,
          name_email_similarity=0.25, housing_status='BA', device_os='other', bank_months_count=None,
          proposed_credit_limit=1000, credit_risk_score=230, keep_alive_session=0, phone_home_valid=0)),
    ('V10', 'Telephone-app channel with no mobile phone and session length not recorded.',
     dict(source='TELEAPP', phone_mobile_valid=0, session_length_in_minutes=None, housing_status='BC',
          device_os='x11', payment_type='AD', prev_address_months_count=24)),
]


# Cases sent at the 1% budget, so the API tests (K05) cover both served budgets; the rest use 5%.
STRICT_BUDGET_CASES = frozenset({'V06', 'V09', 'V10'})


def invalid_cases(valid: dict) -> list[dict]:
    """Ten invalid requests, each breaking one rule of a copy of a valid request."""
    def case(case_id, rule, mutate, loc, kind, reason, send_body=True):
        """Build one invalid case: copy the valid request, apply `mutate`, and record the expected 422 error."""
        body = copy.deepcopy(valid)
        mutate(body)
        return {'id': case_id, 'rule': rule, 'send_body': send_body, 'body': body if send_body else None,
                'expected_status': 422, 'expected_errors': [{'loc': loc, 'type': kind, 'reason': reason}]}

    app = lambda name: ['body', 'application', name]  # noqa: E731 - short location builder
    return [
        case('I01', 'Missing required field', lambda b: b['application'].pop('velocity_6h'),
             app('velocity_6h'), 'missing', 'velocity_6h is required (not nullable, no default).'),
        case('I02', 'Out of range', lambda b: b['application'].update(name_email_similarity=1.5),
             app('name_email_similarity'), 'less_than_equal', 'name_email_similarity must be at most 1.'),
        case('I03', 'Wrong type (text for a number)', lambda b: b['application'].update(zip_count_4w='1200'),
             app('zip_count_4w'), 'int_type', 'zip_count_4w must be a JSON number; numeric strings are rejected.'),
        case('I04', 'Bad category code (wrong case)', lambda b: b['application'].update(device_os='Windows'),
             app('device_os'), 'literal_error', "device_os codes are case-sensitive; 'Windows' is not 'windows'."),
        case('I05', 'Boolean instead of 0/1', lambda b: b['application'].update(email_is_free=True),
             app('email_is_free'), 'literal_error', 'Binary fields take the numbers 1 or 0; true/false are rejected, not coerced.'),
        case('I06', 'Null in a non-nullable field', lambda b: b['application'].update(credit_risk_score=None),
             app('credit_risk_score'), 'int_type', 'credit_risk_score is not nullable.'),
        case('I07', 'Protected attribute sent', lambda b: b['application'].update(customer_age=40),
             app('customer_age'), 'extra_forbidden', 'customer_age is a protected attribute and never collected (OOS07).'),
        case('I08', 'Unknown extra field', lambda b: b['application'].update(favourite_colour='blue'),
             app('favourite_colour'), 'extra_forbidden', 'Only the 26 model fields are accepted.'),
        case('I09', 'Unsupported FPR budget', lambda b: b.update(fpr_budget=0.02),
             ['body', 'fpr_budget'], 'literal_error', 'fpr_budget must be 0.05 or 0.01.'),
        case('I10', 'Empty body', lambda b: None, ['body'], 'missing',
             'No request body was sent; application is required.', send_body=False),
    ]


def label(score: float, threshold: float) -> str:
    """A2 review rule: a score at or above the threshold needs review."""
    return NEEDS_REVIEW if score >= threshold else BELOW


def matches_base_row(applications: list[dict], zip_path: Path) -> list[str]:
    """Ids of cases whose 26 fields equal a real Base row after cleaning (must be empty)."""
    import pandas as pd
    from model.vendor.ai4cyber.data import replace_missing_sentinels
    from scan_field_ranges import read_base

    base = replace_missing_sentinels(read_base(zip_path)[list(RAW_FIELDS)])
    cases = replace_missing_sentinels(pd.DataFrame(applications, columns=list(RAW_FIELDS)))
    copies = []
    for index, case in cases.iterrows():
        # Column-by-column comparison keeps memory low; two missing values count as equal.
        same = pd.Series(True, index=base.index)
        for name in RAW_FIELDS:
            value = case[name]
            same &= base[name].isna() if pd.isna(value) else base[name].eq(value)
        if same.any():
            copies.append(index)
    return copies


def main() -> int:
    """Score the valid cases, check the invalid ones and write the fixture."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--base-zip', type=Path, help='Base.csv.zip, to confirm no case copies a real row')
    args = parser.parse_args()

    model = load_bundle()
    applications = [{**TYPICAL, **changes} for _, _, changes in VALID_SPECS]
    for application in applications:
        assert list(application) == list(RAW_FIELDS)
    scores = score_records(model, applications)

    valid = []
    for (case_id, purpose, _), application, score in zip(VALID_SPECS, applications, scores):
        budget = 0.01 if case_id in STRICT_BUDGET_CASES else 0.05
        body = {'application': application, 'fpr_budget': budget}
        if validate_request(body):
            raise SystemExit(f'{case_id} breaks the schema: {validate_request(body)}')
        score = float(score)
        valid.append({
            'id': case_id, 'purpose': purpose, **body,
            'expected': {
                'threshold': model.threshold(budget),
                'label_at_fpr_budget': label(score, model.threshold(budget)),
                'score': score, 'score_display': f'{score:.12f}',
                'label': {budget: label(score, model.threshold(float(budget))) for budget in ('0.05', '0.01')},
            },
        })

    invalid = invalid_cases({'application': applications[0], 'fpr_budget': 0.05})
    for case in invalid:
        got = [{'loc': e['loc'], 'type': e['type']} for e in validate_request(case['body'])]
        want = [{'loc': e['loc'], 'type': e['type']} for e in case['expected_errors']]
        if got != want:
            raise SystemExit(f"{case['id']}: validator gave {got}, expected {want}")

    if args.base_zip:
        sys.path.insert(0, str(BACKEND / 'scripts'))
        copies = matches_base_row(applications, args.base_zip)
        if copies:
            raise SystemExit(f'Cases equal to a Base row: {[VALID_SPECS[i][0] for i in copies]}')
        print('No valid case equals a Base row.')

    fixture = {
        'description': 'Reference predict requests for the A2 v4 champion (task H02). Valid cases are synthetic '
                       '(hand-written, not BAF Base rows); expected scores come from model.bundle.score_records. '
                       'Built by scripts/build_reference_cases.py; see tests/fixtures/README.md.',
        'model_sha256': model.sha256,
        'prediction_decimals': model.prediction_decimals,
        'thresholds': {'0.05': model.threshold(0.05), '0.01': model.threshold(0.01)},
        'label_rule': f"'{NEEDS_REVIEW}' when score >= threshold, otherwise '{BELOW}'",
        'category_fields': sorted(CATEGORY_FIELDS),
        'valid': valid,
        'invalid': invalid,
    }
    FIXTURE.write_text(json.dumps(fixture, indent=1) + '\n', encoding='utf-8')
    for case in valid:
        print(case['id'], case['expected']['score_display'], case['expected']['label']['0.05'], '|',
              case['expected']['label']['0.01'])
    print(f'Wrote {FIXTURE.relative_to(BACKEND)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
