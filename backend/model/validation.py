"""Check a ``POST /api/predict`` body against ``schema.json`` and report errors in FastAPI's 422 shape.

The reference cases (task H02) use this helper to prove that each invalid case breaks a schema rule, and
the predict endpoint (K05) reuses ``check_field``, ``check_budget`` and the message helpers, so the API and
this helper apply one set of rules with the same wording. Each error is a
dict ``{loc, msg, type}``, where ``loc`` starts with ``"body"`` and ``type`` uses the Pydantic v2 error
names, so the same expectations hold whichever way the API enforces the rules.

Rules (decided for H02 and recorded in ``tests/fixtures/README.md``):

* the body is an object ``{application, fpr_budget, record}``; ``fpr_budget`` is optional (default 0.05) and
  must be exactly 0.05 or 0.01; ``record`` is an optional JSON boolean (default true);
* ``application`` holds exactly the 26 model fields; any other key is rejected, and a protected attribute
  (``customer_age``, ``income``, ``employment_status``) gets its own message (OOS07);
* ``null`` is allowed only where ``nullable`` is true;
* JSON booleans are rejected everywhere: ``true``/``false`` are not silently turned into 1/0;
* numbers sent as strings are rejected; ``int`` fields accept whole numbers (``25`` or ``25.0``);
* category codes must match an option exactly, including case.
"""
from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

from .bundle import PROTECTED_FIELDS, SERVED_BUDGETS

SCHEMA_PATH = Path(__file__).resolve().parent / 'schema.json'
DEFAULT_BUDGET = 0.05
RECORD_MESSAGE = 'record must be true or false'
BODY_MISSING_MESSAGE = 'Request body is required: send {application, fpr_budget}'
BODY_TYPE_MESSAGE = 'Request body must be a JSON object'
APPLICATION_MISSING_MESSAGE = 'application is required: send the 26 model fields'
APPLICATION_TYPE_MESSAGE = 'application must be an object with the 26 model fields'
#: Top-level keys a predict body may hold; ``record`` (default true) says whether to keep a history entry.
REQUEST_FIELDS = ('application', 'fpr_budget', 'record')
BUDGET_MESSAGE = 'fpr_budget must be 0.05 (5% FPR budget) or 0.01 (1% FPR budget)'


@lru_cache(maxsize=1)
def load_fields() -> dict[str, dict]:
    """The 26 schema fields keyed by name, in schema order (read once)."""
    schema = json.loads(SCHEMA_PATH.read_text(encoding='utf-8'))
    return {field['name']: field for field in schema['fields']}


def _error(loc: list, msg: str, kind: str) -> dict:
    """One error entry in FastAPI's ``{loc, msg, type}`` shape."""
    return {'loc': loc, 'msg': msg, 'type': kind}


def _is_number(value: Any) -> bool:
    """True for a finite JSON number; bool is excluded because it is a subclass of int in Python."""
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        # A JSON integer with hundreds of digits cannot become a float; treat it as not a number (422).
        return False


def _range_text(field: dict) -> str:
    """Allowed-values phrase for a numeric field, e.g. ``a whole number between 1 and 6700``."""
    noun = 'a whole number' if field['kind'] == 'int' else 'a number'
    return f"{noun} between {field['min']} and {field['max']}"


def _options_text(field: dict) -> str:
    """Allowed-values phrase for a category or binary field, e.g. ``1 (Yes) or 0 (No)``."""
    if field['kind'] == 'binary':
        return ' or '.join(f"{option['value']} ({option['label']})" for option in field['options'])
    codes = ', '.join(repr(option['value']) for option in field['options'])
    return f'one of {codes} (case-sensitive)'


def missing_message(name: str) -> str:
    """Message for a required field that was not sent; names the field and what it accepts."""
    field = load_fields().get(name)
    if field is None:
        return f'{name} is required'
    allowed = _options_text(field) if field['kind'] in ('category', 'binary') else _range_text(field)
    return f"{field['label']} is required: send {allowed}"


def extra_message(name: str) -> str:
    """Message for a key that is not one of the 26 model fields.

    A protected attribute gets its own wording: it is refused because it is never collected, and the
    text does not suggest it has any bearing on a result (OOS07).
    """
    if name in PROTECTED_FIELDS:
        return f'{name} is not accepted: it is a protected attribute and not a model input'
    return f'{name} is not a model field'


def request_extra_message(name: str) -> str:
    """Message for an unknown top-level key in the predict body."""
    return f'{name} is not a request field: send application, fpr_budget and record only'


def check_field(field: dict, value: Any) -> tuple[str, str] | None:
    """Return ``(type, msg)`` when ``value`` breaks the field's rules, or ``None`` when it is valid."""
    kind = field['kind']
    label = field['label']
    if value is None:
        if field['nullable']:
            return None
        # Same error names Pydantic gives for a null in a non-optional field of that kind.
        missing_type = {'number': 'float_type', 'int': 'int_type'}.get(kind, 'literal_error')
        allowed = _options_text(field) if kind in ('category', 'binary') else _range_text(field)
        return missing_type, f'{label} cannot be empty: send {allowed}'

    if kind in ('category', 'binary'):
        allowed = [option['value'] for option in field['options']]
        # A binary field takes the numbers 1 or 0 only; ``True == 1`` in Python, so bool is checked first.
        ok = (value in allowed and isinstance(value, str)) if kind == 'category' else (
            _is_number(value) and value in allowed)
        if ok:
            return None
        return 'literal_error', f'{label} must be {_options_text(field)}'

    if not _is_number(value):
        # Text such as "1200" and true/false are refused rather than converted (H02 decision).
        return ('int_type' if kind == 'int' else 'float_type'), f'{label} must be {_range_text(field)}'
    if kind == 'int' and not float(value).is_integer():
        return 'int_from_float', f'{label} must be {_range_text(field)}'
    if field['min'] is not None and value < field['min']:
        return 'greater_than_equal', f'{label} must be {_range_text(field)}'
    if field['max'] is not None and value > field['max']:
        return 'less_than_equal', f'{label} must be {_range_text(field)}'
    return None


def check_budget(value: Any) -> tuple[str, str] | None:
    """Return ``(type, msg)`` when ``value`` is not a served FPR budget (0.05 or 0.01), else ``None``."""
    if _is_number(value) and float(value) in SERVED_BUDGETS:
        return None
    return 'literal_error', BUDGET_MESSAGE


def validate_application(application: Any, prefix: tuple = ('body', 'application')) -> list[dict]:
    """Errors for an application object: missing, extra, protected and badly typed or ranged fields."""
    if not isinstance(application, dict):
        return [_error(list(prefix), APPLICATION_TYPE_MESSAGE, 'model_attributes_type')]
    fields = load_fields()
    errors = []
    for name, field in fields.items():
        if name not in application:
            errors.append(_error([*prefix, name], missing_message(name), 'missing'))
            continue
        problem = check_field(field, application[name])
        if problem:
            errors.append(_error([*prefix, name], problem[1], problem[0]))
    for name in application:
        if name in fields:
            continue
        # OOS07: protected attributes are never collected; extra_message says so explicitly.
        errors.append(_error([*prefix, name], extra_message(name), 'extra_forbidden'))
    return errors


def validate_request(body: Any) -> list[dict]:
    """Errors for a whole predict request body; an empty list means the body is valid."""
    if body is None:
        return [_error(['body'], BODY_MISSING_MESSAGE, 'missing')]
    if not isinstance(body, dict):
        return [_error(['body'], BODY_TYPE_MESSAGE, 'model_attributes_type')]
    errors = []
    if 'application' not in body:
        errors.append(_error(['body', 'application'], APPLICATION_MISSING_MESSAGE, 'missing'))
    else:
        errors.extend(validate_application(body['application']))
    problem = check_budget(body.get('fpr_budget', DEFAULT_BUDGET))
    if problem:
        errors.append(_error(['body', 'fpr_budget'], problem[1], problem[0]))
    record = body.get('record', True)
    if not isinstance(record, bool):
        errors.append(_error(['body', 'record'], RECORD_MESSAGE, 'bool_type'))
    for name in body:
        if name not in REQUEST_FIELDS:
            errors.append(_error(['body', name], request_extra_message(name), 'extra_forbidden'))
    return errors
