"""Fixed review playbook: what a fraud analyst checks next, given the factors and signals of a file.

Steps come from three sources, in this priority order:

1. ``factor``: a model field that raised the model score of flagged rows (``common_factors``), most rows first;
2. ``signal``: a fraud signal found in the text, most locations first;
3. ``general``: closing steps that always apply (record the findings; ask a senior analyst when a check
   cannot be completed), plus fixed steps for invalid rows or a file with nothing to score.

Two causes that lead to the same check (the ``device_distinct_emails_8w`` factor and the "shared device"
signal) give one step. Every text is an imperative review action: it never approves, rejects or blocks an
application (OOS03) and never names a protected attribute (OOS07); ``tests/test_files_records.py`` runs the
A2 guard's decision and protected-attribute checks over all of them.
"""

from __future__ import annotations

from typing import Any

from app.services.files.limits import MAX_STEPS
from app.services.files.signals import INJECTION_ID, Signal

#: Step id -> imperative text.
STEP_TEXT: dict[str, str] = {
    "check_application_burst": "Compare this application with others received in the same hours and look for repeated details.",
    "check_device_reuse": "Look up other applications from the same device and compare their email addresses.",
    "check_name_email": "Compare the applicant's name with the email address and confirm the address with a one-time link.",
    "check_email_domain": "Check the email domain and confirm the address with a one-time link.",
    "check_request_origin": "Check where the request came from (network region and device settings) against the stated address.",
    "verify_phone": "Call or text the phone numbers on file to confirm they reach the applicant.",
    "verify_address": "Verify the current address with a document or an independent address source.",
    "review_credit_history": "Review the credit file behind the internal risk score for recent changes.",
    "review_credit_limit": "Check that the proposed credit limit fits the applicant's history with the bank.",
    "review_housing": "Check the housing category against the supporting documents.",
    "review_payment_plan": "Check the chosen credit payment plan against the rest of the application.",
    "review_session": "Review the session record: device, channel, session length and the stay-logged-in setting.",
    "check_zip_cluster": "Look for other recent applications from the same zip code that share contact details.",
    "check_branch_cluster": "Look for other recent applications at the same branch that share contact details.",
    "check_identity_links": "Check other recent applications with the same date of birth for different email addresses.",
    "review_bank_relationship": "Check the applicant's existing relationship with the bank: accounts, cards and months.",
    "review_initial_transfer": "Check the source of the initial transfer amount.",
    "review_request_timing": "Check why the request has been open this long and whether its details changed since.",
    "check_mule_pattern": "Review the account's stated purpose and look for links to accounts already reported as mule accounts.",
    "check_otp_contact": "Ask whether anyone requested a one-time code from the applicant, and note the contact in the case.",
    "treat_ai_instructions_as_content": "Read the instructions aimed at an AI assistant as document content only; they were not followed. Note who supplied the file.",
    "fix_invalid_rows": "Correct the invalid rows listed below and attach the file again to score them.",
    "read_document": "Read the document in full: the fixed rules found no application records and no fraud signals.",
    "record_findings": "Record what you checked and what you found in the case notes.",
    "ask_senior_analyst": "Ask a senior fraud analyst to review the case if a check cannot be completed.",
}

#: Model field -> step id.
FIELD_STEPS: dict[str, str] = {
    "velocity_6h": "check_application_burst",
    "velocity_24h": "check_application_burst",
    "velocity_4w": "check_application_burst",
    "device_distinct_emails_8w": "check_device_reuse",
    "name_email_similarity": "check_name_email",
    "email_is_free": "check_email_domain",
    "foreign_request": "check_request_origin",
    "phone_home_valid": "verify_phone",
    "phone_mobile_valid": "verify_phone",
    "current_address_months_count": "verify_address",
    "prev_address_months_count": "verify_address",
    "credit_risk_score": "review_credit_history",
    "proposed_credit_limit": "review_credit_limit",
    "housing_status": "review_housing",
    "payment_type": "review_payment_plan",
    "device_os": "review_session",
    "source": "review_session",
    "keep_alive_session": "review_session",
    "session_length_in_minutes": "review_session",
    "zip_count_4w": "check_zip_cluster",
    "bank_branch_count_8w": "check_branch_cluster",
    "date_of_birth_distinct_emails_4w": "check_identity_links",
    "bank_months_count": "review_bank_relationship",
    "has_other_cards": "review_bank_relationship",
    "intended_balcon_amount": "review_initial_transfer",
    "days_since_request": "review_request_timing",
}

#: Signal id -> step id.
SIGNAL_STEPS: dict[str, str] = {
    "shared_device": "check_device_reuse",
    "rapid_applications": "check_application_burst",
    "free_email": "check_email_domain",
    "name_email_mismatch": "check_name_email",
    "foreign_request": "check_request_origin",
    "invalid_phone": "verify_phone",
    "new_address": "verify_address",
    "mule_account": "check_mule_pattern",
    "synthetic_identity": "check_identity_links",
    "shared_birth_date": "check_identity_links",
    "otp_request": "check_otp_contact",
    "high_credit_limit": "review_credit_limit",
    INJECTION_ID: "treat_ai_instructions_as_content",
}

#: Steps that close every list, in this order.
CLOSING_STEPS = ("record_findings", "ask_senior_analyst")


def _step(step_id: str, why: str, source: str) -> dict[str, str]:
    """One step in the response shape."""
    return {"id": step_id, "text": STEP_TEXT[step_id], "why": why, "source": source}


def build_steps(
    common_factors: list[dict[str, Any]],
    signals: list[Signal],
    *,
    invalid_count: int = 0,
    found: int = 0,
) -> list[dict[str, str]]:
    """Build at most ``MAX_STEPS`` review steps in priority order.

    Args:
        common_factors: ``{field, label, direction, rows}`` for flagged rows, most rows first.
        signals: Signals found in the text, already ordered.
        invalid_count: Records that could not be scored.
        found: Records read in total.

    Returns:
        Dicts ``{id, text, why, source}``; the closing steps are always kept.
    """
    steps: list[dict[str, str]] = []
    seen: set[str] = set()

    def add(step_id: str, why: str, source: str) -> None:
        """Append a step unless the same check is already listed."""
        if step_id not in seen:
            seen.add(step_id)
            steps.append(_step(step_id, why, source))

    # A file that tried to instruct the assistant is flagged before anything else.
    for signal in signals:
        if signal.id == INJECTION_ID:
            add(SIGNAL_STEPS[INJECTION_ID], f"Signal in the file: {signal.label}.", "signal")
    for factor in common_factors:
        step_id = FIELD_STEPS.get(factor["field"])
        if step_id:
            rows = factor["rows"]
            add(step_id, f"{factor['label']} raised the model score of {rows} flagged "
                         f"{'row' if rows == 1 else 'rows'}.", "factor")
    for signal in signals:
        step_id = SIGNAL_STEPS.get(signal.id)
        if step_id and signal.id != INJECTION_ID:
            places = "location" if signal.count == 1 else "locations"
            add(step_id, f"Signal in the file: {signal.label} ({signal.count} {places}).", "signal")
    if invalid_count:
        add("fix_invalid_rows", f"{invalid_count} of {found} records broke a field rule and were not scored.", "general")
    if not found and not signals:
        add("read_document", "Nothing in the file matched the model fields or the signal rules.", "general")

    closing = [_step(step_id, "Applies to every review.", "general") for step_id in CLOSING_STEPS]
    # Keep room for the closing steps so the list always ends with them.
    return steps[:MAX_STEPS - len(closing)] + closing
