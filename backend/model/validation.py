"""Check a ``POST /api/predict`` body against ``schema.json`` and report errors in FastAPI's 422 shape.

The reference cases (task H02) use this helper to prove that each invalid case breaks a schema rule, and
the predict endpoint (K05) can reuse it, or its Pydantic models can be tested against it. Each error is a
dict ``{loc, msg, type}``, where ``loc`` starts with ``"body"`` and ``type`` uses the Pydantic v2 error
names, so the same expectations hold whichever way the API enforces the rules.

Rules (decided for H02 and recorded in ``tests/fixtures/README.md``):

* the body is an object ``{application, fpr_budget}``; ``fpr_budget`` is optional (default 0.05) and must
  be exactly 0.05 or 0.01;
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
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def check_field(field: dict, value: Any) -> tuple[str, str] | None:
    """Return ``(type, msg)`` when ``value`` breaks the field's rules, or ``None`` when it is valid."""
    kind = field['kind']
    if value is None:
        if field['nullable']:
            return None
        # Same error names Pydantic gives for a null in a non-optional field of that kind.
        missing_type = {'number': 'float_type', 'int': 'int_type'}.get(kind, 'literal_error')
        return missing_type, f"{field['label']} is required and cannot be empty"

    if kind in ('category', 'binary'):
        allowed = [option['value'] for option in field['options']]
        # A binary field takes the numbers 1 or 0 only; ``True == 1`` in Python, so bool is checked first.
        ok = (value in allowed and isinstance(value, str)) if kind == 'category' else (
            _is_number(value) and value in allowed)
        if ok:
            return None
        shown = ', '.join(repr(option) for option in allowed)
        return 'literal_error', f"{field['label']} must be one of {shown}"

    if not _is_number(value):
        expected = 'a whole number' if kind == 'int' else 'a number'
        return ('int_type' if kind == 'int' else 'float_type'), f"{field['label']} must be {expected}"
    if kind == 'int' and not float(value).is_integer():
        return 'int_from_float', f"{field['label']} must be a whole number"
    if field['min'] is not None and value < field['min']:
        return 'greater_than_equal', f"{field['label']} must be at least {field['min']}"
    if field['max'] is not None and value > field['max']:
        return 'less_than_equal', f"{field['label']} must be at most {field['max']}"
    return None


def validate_application(application: Any, prefix: tuple = ('body', 'application')) -> list[dict]:
    """Errors for an application object: missing, extra, protected and badly typed or ranged fields."""
    if not isinstance(application, dict):
        return [_error(list(prefix), 'Application must be an object with the 26 model fields', 'model_type')]
    fields = load_fields()
    errors = []
    for name, field in fields.items():
        if name not in application:
            errors.append(_error([*prefix, name], f"{field['label']} is required", 'missing'))
            continue
        problem = check_field(field, application[name])
        if problem:
            errors.append(_error([*prefix, name], problem[1], problem[0]))
    for name in application:
        if name in fields:
            continue
        if name in PROTECTED_FIELDS:
            # OOS07: protected attributes are never collected; say so instead of a generic message.
            msg = f'{name} is a protected attribute and is not accepted; it is not a model input'
        else:
            msg = f'{name} is not a model field'
        errors.append(_error([*prefix, name], msg, 'extra_forbidden'))
    return errors


def validate_request(body: Any) -> list[dict]:
    """Errors for a whole predict request body; an empty list means the body is valid."""
    if body is None:
        return [_error(['body'], 'Request body is required', 'missing')]
    if not isinstance(body, dict):
        return [_error(['body'], 'Request body must be a JSON object', 'model_attributes_type')]
    errors = []
    if 'application' not in body:
        errors.append(_error(['body', 'application'], 'application is required', 'missing'))
    else:
        errors.extend(validate_application(body['application']))
    budget = body.get('fpr_budget', DEFAULT_BUDGET)
    if not (_is_number(budget) and float(budget) in SERVED_BUDGETS):
        errors.append(_error(['body', 'fpr_budget'], 'fpr_budget must be 0.05 or 0.01', 'literal_error'))
    for name in body:
        if name not in ('application', 'fpr_budget'):
            errors.append(_error(['body', name], f'{name} is not a request field', 'extra_forbidden'))
    return errors
