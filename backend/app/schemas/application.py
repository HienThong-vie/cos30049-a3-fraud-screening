"""Request model for the 26-field application scored by ``POST /api/predict``.

The model is built from ``model/schema.json`` at import time, so it and ``GET /api/schema`` describe
the same inputs (decision D3). Every field runs one validator, ``model.validation.check_field``, which
is also the helper the reference-case tests use; the API and those tests therefore share one set of
rules and one set of messages. The rules are strict on purpose (see ``tests/fixtures/README.md``):

* no coercion of ``true``/``false`` or of numeric text such as ``"1200"``;
* ``int`` fields accept whole numbers only (``25`` or ``25.0``);
* category codes are case-sensitive; binary fields take 1 or 0;
* ``null`` (or omission) is allowed only for the six nullable fields.

Unknown keys are rejected, which also rejects the protected attributes ``customer_age``, ``income``
and ``employment_status`` (OOS07); the 422 handler gives those a message of their own.
"""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, WrapValidator, create_model
from pydantic_core import PydanticCustomError

from model.bundle import PROTECTED_FIELDS as _PROTECTED
from model.validation import check_field, load_fields

#: Fields that are never accepted; listed here so error text and tests can name them (OOS07).
PROTECTED_FIELDS = _PROTECTED

#: Python type behind each schema ``kind`` before options or nullability are applied.
_BASE_TYPES = {"number": float, "int": int}


def _strict_validator(spec: dict) -> WrapValidator:
    """Build the wrap validator that applies ``check_field`` to one schema field.

    Args:
        spec: The field's entry from ``schema.json``.

    Returns:
        A ``WrapValidator`` that raises the field-specific error or passes a normalised value on.
    """

    def validate(value: Any, handler):
        """Check ``value`` with the shared rules, then hand a normalised value to Pydantic.

        Args:
            value: The raw JSON value for this field.
            handler: Pydantic's own validator for the declared type.

        Returns:
            The validated value.

        Raises:
            PydanticCustomError: With the H02 error type and a message naming the field and the
                allowed values.
        """
        problem = check_field(spec, value)
        if problem:
            raise PydanticCustomError(problem[0], problem[1])
        if value is None:
            return handler(None)
        # Normalise after the strict check so Pydantic's lax mode never has to convert anything:
        # 25.0 becomes 25 for int and binary fields, and 25 becomes 25.0 for number fields.
        if spec["kind"] in ("int", "binary"):
            value = int(value)
        elif spec["kind"] == "number":
            value = float(value)
        return handler(value)

    return WrapValidator(validate)


def _field_definition(spec: dict) -> tuple[Any, Any]:
    """Turn one ``schema.json`` field into a ``create_model`` (type, default) pair.

    Args:
        spec: The field's entry from ``schema.json``.

    Returns:
        The annotated type and its ``Field`` default (required, or ``None`` when nullable).
    """
    if spec["kind"] in ("category", "binary"):
        # Literal of the option values gives /docs an enum; the wrap validator still decides.
        base: Any = Literal[tuple(option["value"] for option in spec["options"])]
        constraints: dict[str, Any] = {}
    else:
        base = _BASE_TYPES[spec["kind"]]
        constraints = {"ge": spec["min"], "le": spec["max"]}
    if spec["nullable"]:
        base = base | None
    info = Field(
        default=None if spec["nullable"] else ...,
        title=spec["label"],
        description=spec["help"],
        **constraints,
    )
    return Annotated[base, _strict_validator(spec)], info


class _ApplicationBase(BaseModel):
    """Shared configuration for the generated ``Application`` model."""

    # extra="forbid": unknown and protected fields give a 422 instead of being ignored.
    model_config = ConfigDict(extra="forbid")


#: One account-opening application: the 26 raw inputs of the champion, in schema order. Twenty are
#: required; the six nullable ones may be ``null`` or omitted to mean "not recorded".
Application = create_model(
    "Application",
    __base__=_ApplicationBase,
    __doc__="One account-opening application: the 26 raw model inputs from GET /api/schema.",
    **{name: _field_definition(spec) for name, spec in load_fields().items()},
)
