"""Missing-value sentinel rules of the BAF dataset, vendored from the A2 ``ai4cyber`` package.

Why this module is vendored
---------------------------
``replace_missing_sentinels`` (in ``data.py`` next to this file) needs these two sets to know which
BAF fields encode "not recorded" as a negative number. The A2 worker cleaned every record with them
before building features, so A3 must apply the same rules to reproduce the A2 scores.

Source
------
A2 repository ``COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-1``, branch
``account-applications``, file ``baf/experiment_suite/pipelines/baf/src/ai4cyber/constants.py``
(commit c4346595a577ab3d033831ab7501eaf8046db254). Only the two constants used by
``replace_missing_sentinels`` are kept; the dataset column list, variant notes and notice text are
left out.
"""

# These fields use documented negative missing-value sentinels. All use exactly
# -1 except intended_balcon_amount, for which every negative value means missing.
# Other numeric fields, such as credit_risk_score, may contain legitimate negatives.
MISSING_SENTINEL_COLUMNS = {
    "prev_address_months_count",
    "current_address_months_count",
    "intended_balcon_amount",
    "bank_months_count",
    "session_length_in_minutes",
    "device_distinct_emails_8w",
}

ALL_NEGATIVE_MISSING_COLUMNS = {"intended_balcon_amount"}
