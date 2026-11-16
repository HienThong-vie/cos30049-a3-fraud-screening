"""Request model for the 26-field application scored by ``POST /api/predict``.

The field rules (kind, range, options, nullable) are copied from
``model/schema.json`` so that this model and ``GET /api/schema`` describe the same
inputs (decision D3). Unknown keys are rejected, which also rejects the protected
attributes ``customer_age``, ``income`` and ``employment_status`` (OOS07).
Task K05 replaces the stock messages with field-specific ones.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

#: Fields that are never accepted; listed here so error text can name them (OOS07).
PROTECTED_FIELDS = ("customer_age", "income", "employment_status")

Binary = Literal[0, 1]


class Application(BaseModel):
    """One account-opening application: the 26 raw inputs of the champion model.

    Twenty fields are required. Six may be ``null`` (or omitted) to mean "not
    recorded": they default to ``None``. Binary fields take the integers 1 or 0.
    Category codes are case-sensitive.
    """

    # extra="forbid": unknown and protected fields give a 422 instead of being ignored.
    model_config = ConfigDict(extra="forbid")

    # --- Applicant -----------------------------------------------------------
    housing_status: Literal["BA", "BB", "BC", "BD", "BE", "BF", "BG"] = Field(
        description="Anonymised residential status code."
    )
    credit_risk_score: int = Field(ge=-170, le=389, description="Internal credit risk score; negative values are valid.")

    # --- Address and contact -------------------------------------------------
    prev_address_months_count: int | None = Field(
        default=None, ge=5, le=383, description="Months at previous address. Null if not recorded."
    )
    current_address_months_count: int | None = Field(
        default=None, ge=0, le=428, description="Months at current address. Null if not recorded."
    )
    zip_count_4w: int = Field(ge=1, le=6700, description="Applications from the same zip code in the last 4 weeks.")
    name_email_similarity: float = Field(ge=0, le=1, description="Name-email similarity, 0 (unrelated) to 1 (very similar).")
    email_is_free: Binary = Field(description="1 if the email is on a free domain, else 0.")
    phone_home_valid: Binary = Field(description="1 if the home phone is valid, else 0.")
    phone_mobile_valid: Binary = Field(description="1 if the mobile phone is valid, else 0.")

    # --- Application details -------------------------------------------------
    payment_type: Literal["AA", "AB", "AC", "AD", "AE"] = Field(description="Anonymised credit payment plan code.")
    proposed_credit_limit: int = Field(ge=190, le=2100, description="Proposed credit limit (multiple of 10 in the data).")
    intended_balcon_amount: float | None = Field(
        default=None, ge=0, le=113, description="Initial transfer amount. Null if not recorded."
    )
    bank_months_count: int | None = Field(
        default=None, ge=1, le=32, description="Months with a previous bank account. Null if not recorded."
    )
    has_other_cards: Binary = Field(description="1 if the applicant holds other cards from the bank, else 0.")
    days_since_request: float = Field(ge=0, le=79, description="Days since the application request.")
    source: Literal["INTERNET", "TELEAPP"] = Field(description="Channel the application came through.")
    foreign_request: Binary = Field(description="1 if the request came from a different country, else 0.")

    # --- Device and session --------------------------------------------------
    device_os: Literal["windows", "macintosh", "linux", "x11", "other"] = Field(description="Operating system of the device.")
    session_length_in_minutes: float | None = Field(
        default=None, ge=0, le=86, description="Session length in minutes. Null if not recorded."
    )
    keep_alive_session: Binary = Field(description="1 if the user chose keep-alive on the session, else 0.")
    device_distinct_emails_8w: int | None = Field(
        default=None, ge=0, le=2, description="Distinct emails seen on the device in 8 weeks. Null if not recorded."
    )

    # --- Activity counts -----------------------------------------------------
    velocity_6h: float = Field(ge=-171, le=16716, description="Application velocity over the last 6 hours.")
    velocity_24h: float = Field(ge=1300, le=9507, description="Application velocity over the last 24 hours.")
    velocity_4w: float = Field(ge=2825, le=6995, description="Application velocity over the last 4 weeks.")
    bank_branch_count_8w: int = Field(ge=0, le=2385, description="Applications at the chosen branch in 8 weeks.")
    date_of_birth_distinct_emails_4w: int = Field(
        ge=0, le=39, description="Distinct emails for the same date of birth in 4 weeks."
    )
