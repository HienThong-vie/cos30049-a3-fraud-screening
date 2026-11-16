"""Tests for the reference cases (task H02) in ``tests/fixtures/reference_cases.json``.

The valid cases are scored through ``model.bundle`` and must give the stored scores (12 decimals) and
labels at both FPR budgets. The invalid cases are checked against ``model.validation.validate_request``,
which applies the ``schema.json`` rules; the predict endpoint tests (K05) send the same cases to the API.
The coverage tests make sure the set keeps its purpose if someone edits it: both labels, every category
level, every nullable field left empty somewhere, and the schema minimum and maximum of each range.

Requirement links: FR002 (validation), FR004 (score and label), FR005 (thresholds), OOS07 (protected
fields rejected), NFR007 (field-specific errors).
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from model.bundle import RAW_FIELDS, load_bundle, score_records
from model.validation import load_fields, validate_request

FIXTURES = Path(__file__).resolve().parent / 'fixtures'
CASES = json.loads((FIXTURES / 'reference_cases.json').read_text(encoding='utf-8'))
VALID = CASES['valid']
INVALID = CASES['invalid']
LABELS = {'Needs review', 'Below review threshold'}


@pytest.fixture(scope='module')
def model():
    """The champion, loaded once for the module."""
    return load_bundle()


def test_fixture_shape():
    """Ten valid cases with exactly the 26 fields in model order, and ten invalid cases."""
    assert len(VALID) == 10 and len(INVALID) == 10
    for case in VALID:
        assert list(case['application']) == list(RAW_FIELDS), case['id']
        assert case['fpr_budget'] in (0.05, 0.01)
    assert len({case['id'] for case in VALID + INVALID}) == 20


def test_valid_cases_score_as_recorded(model):
    """Batch scoring reproduces every stored score to 12 decimals."""
    scores = score_records(model, [case['application'] for case in VALID])
    for case, score in zip(VALID, scores):
        assert f'{score:.12f}' == case['expected']['score_display'], case['id']
        assert score == pytest.approx(case['expected']['score'], abs=1e-12), case['id']


def test_valid_case_labels_follow_the_thresholds(model):
    """Labels at both budgets follow ``score >= threshold`` with the bundle thresholds."""
    for case in VALID:
        expected = case['expected']
        for budget, label in expected['label'].items():
            threshold = model.threshold(float(budget))
            assert label == ('Needs review' if expected['score'] >= threshold else 'Below review threshold')
        assert expected['threshold'] == model.threshold(case['fpr_budget'])
        assert expected['label_at_fpr_budget'] == expected['label'][str(case['fpr_budget'])]


def test_valid_cases_cover_labels_categories_nulls_and_edges():
    """The set exercises both labels, every option, every nullable null and each range end."""
    labels_5 = {case['expected']['label']['0.05'] for case in VALID}
    labels_1 = {case['expected']['label']['0.01'] for case in VALID}
    assert labels_5 == LABELS and labels_1 == LABELS
    assert {case['fpr_budget'] for case in VALID} == {0.05, 0.01}

    for name, field in load_fields().items():
        values = [case['application'][name] for case in VALID]
        if field['options']:
            assert {option['value'] for option in field['options']} <= set(values), name
        if field['nullable']:
            assert None in values, f'{name} is never null'
        if field['min'] is not None:
            assert field['min'] in values and field['max'] in values, f'{name} misses its min or max'


def test_valid_cases_pass_the_schema():
    """Every valid request body is accepted by the schema validator."""
    for case in VALID:
        body = {'application': case['application'], 'fpr_budget': case['fpr_budget']}
        assert validate_request(body) == [], case['id']


@pytest.mark.parametrize('case', INVALID, ids=[case['id'] for case in INVALID])
def test_invalid_case_is_rejected_where_expected(case):
    """Each invalid case gives exactly its expected error location and type, with a message."""
    errors = validate_request(case['body'] if case['send_body'] else None)
    assert [(e['loc'], e['type']) for e in errors] == [
        (e['loc'], e['type']) for e in case['expected_errors']]
    assert all(e['msg'] for e in errors)


def test_invalid_cases_cover_the_planned_rules():
    """The ten rules named in the H02 plan are all present."""
    rules = {case['rule'] for case in INVALID}
    assert rules == {
        'Missing required field', 'Out of range', 'Wrong type (text for a number)',
        'Bad category code (wrong case)', 'Boolean instead of 0/1', 'Null in a non-nullable field',
        'Protected attribute sent', 'Unknown extra field', 'Unsupported FPR budget', 'Empty body',
    }


def test_protected_attributes_are_rejected_with_a_clear_message():
    """Each protected attribute (OOS07) is refused by name, not passed through."""
    application = dict(VALID[0]['application'])
    for name in ('customer_age', 'income', 'employment_status'):
        errors = validate_request({'application': {**application, name: 1}})
        assert [e['loc'] for e in errors] == [['body', 'application', name]]
        assert 'protected attribute' in errors[0]['msg']


def test_a2_examples_pass_the_schema():
    """The A2 example records (whole-number floats such as 25.0 in int fields) are accepted."""
    examples = json.loads((FIXTURES / 'a2_reference_scores.json').read_text(encoding='utf-8'))['examples']
    for example in examples:
        assert validate_request({'application': example['application']}) == []


@pytest.mark.parametrize('field, value, kind', [
    ('current_address_months_count', 25.5, 'int_from_float'),
    ('velocity_24h', 1299.99, 'greater_than_equal'),
    ('source', 'internet', 'literal_error'),
    ('keep_alive_session', 2, 'literal_error'),
    ('keep_alive_session', False, 'literal_error'),
    ('payment_type', None, 'literal_error'),
    ('days_since_request', None, 'float_type'),
    ('session_length_in_minutes', float('nan'), 'float_type'),
])
def test_validator_edge_rules(field, value, kind):
    """Further single-field rules that K05's API must also enforce."""
    application = {**VALID[0]['application'], field: value}
    errors = validate_request({'application': application})
    assert [(e['loc'][-1], e['type']) for e in errors] == [(field, kind)]
