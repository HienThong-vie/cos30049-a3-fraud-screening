"""Prediction history hook used by ``POST /api/predict``.

Decision D1 (NFR004, C10): the history lives in server memory only and keeps a result summary, never
the submitted application values. This module is the single place the predict route hands a result
to; task H04b turns ``record_prediction`` into the in-memory store behind ``GET /api/predictions``.
"""

from collections.abc import Mapping
from typing import Any

#: The only keys a history entry may hold (D1). Application values are never among them.
HISTORY_FIELDS = ("id", "scored_at", "score", "threshold", "fpr_budget", "label", "factors")


def make_summary(result: Mapping[str, Any]) -> dict[str, Any]:
    """Keep only the history fields of a scoring result.

    Args:
        result: A scoring result such as ``ScoreResult.to_dict()``.

    Returns:
        A new dict with exactly the ``HISTORY_FIELDS`` keys; factors are copied so later changes to
        the response cannot alter the stored entry.
    """
    summary = {key: result[key] for key in HISTORY_FIELDS}
    summary["factors"] = [dict(factor) for factor in result["factors"]]
    return summary


def record_prediction(summary: Mapping[str, Any]) -> None:
    """Store one result summary in the history.

    No-op until task H04b adds the lock-guarded in-memory store.

    Args:
        summary: The output of ``make_summary``; holds no application values.
    """
    return None
