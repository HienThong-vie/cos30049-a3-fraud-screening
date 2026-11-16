"""BAF missing-value cleaning step, vendored from the A2 ``ai4cyber.data`` module.

Why this module is vendored
---------------------------
The A2 scoring path ran ``replace_missing_sentinels`` on every record before ``baf_features``. It turns
the BAF "not recorded" codes into real missing values, which is what the 6 missing-value flags of the
champion were trained on. A3 calls the same function so that a record sent with ``null`` and the same
record sent with the old ``-1`` code both reach the model as missing and get the same score.

Source
------
A2 repository ``COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-1``, branch
``account-applications``, file ``baf/experiment_suite/pipelines/baf/src/ai4cyber/data.py``
(commit c4346595a577ab3d033831ab7501eaf8046db254). Only ``replace_missing_sentinels`` is kept, with its
logic unchanged. The training helpers in that file (CSV loading, temporal splits, the scikit-learn
preprocessor) are not needed to serve the model and are left out.
"""
import pandas as pd

from .constants import ALL_NEGATIVE_MISSING_COLUMNS, MISSING_SENTINEL_COLUMNS


def replace_missing_sentinels(frame: pd.DataFrame) -> pd.DataFrame:
    """Convert documented missing-value sentinels to NaN before preprocessing."""
    cleaned = frame.copy()
    cleaned.attrs.update(frame.attrs)
    for column in sorted(MISSING_SENTINEL_COLUMNS & set(cleaned.columns)):
        if column in ALL_NEGATIVE_MISSING_COLUMNS:
            # intended_balcon_amount: every negative value means "not recorded", not only -1.
            cleaned[column] = cleaned[column].mask(cleaned[column].lt(0))
        else:
            cleaned[column] = cleaned[column].mask(cleaned[column].eq(-1))
    return cleaned
