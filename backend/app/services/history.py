"""In-memory prediction history behind ``GET /api/predictions`` and ``DELETE /api/predictions/{id}``.

Decision D1 (NFR004, C10): the history lives in server memory only and keeps a result summary, never
the submitted application values. Nothing is written to disk, and the store is emptied by a restart.
``POST /api/predict`` hands each recorded result to ``record_prediction``; the routes read and delete
through the same store.
"""

from __future__ import annotations

import threading
from collections import OrderedDict
from collections.abc import Mapping
from typing import Any

#: The only keys a history entry may hold (D1). Application values are never among them.
HISTORY_FIELDS = ("id", "scored_at", "score", "threshold", "fpr_budget", "label", "factors")

#: Number of entries kept; once full, recording a new result drops the oldest one.
MAX_HISTORY = 200

#: Factors kept per entry. The result view shows more; the history list only needs the leading ones.
SUMMARY_FACTORS = 3


def make_summary(result: Mapping[str, Any]) -> dict[str, Any]:
    """Keep only the history fields of a scoring result.

    Args:
        result: A scoring result such as ``ScoreResult.to_dict()``.

    Returns:
        A new dict with exactly the ``HISTORY_FIELDS`` keys; factors are copied (the top
        ``SUMMARY_FACTORS``, largest first) so later changes to the response cannot alter the entry.
    """
    summary = {key: result[key] for key in HISTORY_FIELDS}
    summary["factors"] = [dict(factor) for factor in result["factors"][:SUMMARY_FACTORS]]
    return summary


class HistoryStore:
    """Bounded, thread-safe store of result summaries, newest last.

    A lock guards every access because scoring runs in worker threads while list and delete
    requests run on the event loop.
    """

    def __init__(self, max_items: int = MAX_HISTORY) -> None:
        """Create an empty store.

        Args:
            max_items: Capacity; the oldest entry is dropped when a new one would exceed it.
        """
        self._max_items = max_items
        self._items: OrderedDict[str, dict[str, Any]] = OrderedDict()
        self._lock = threading.Lock()

    def add(self, summary: Mapping[str, Any]) -> None:
        """Store one summary, dropping the oldest entry if the store is full.

        Args:
            summary: The output of ``make_summary``. Only ``HISTORY_FIELDS`` keys are copied, so even a
                careless caller cannot put extra data into the store.
        """
        entry = {key: summary[key] for key in HISTORY_FIELDS}
        entry["factors"] = [dict(factor) for factor in entry["factors"]]
        with self._lock:
            self._items[entry["id"]] = entry
            while len(self._items) > self._max_items:
                self._items.popitem(last=False)

    def list(self, limit: int | None = None) -> list[dict[str, Any]]:
        """Return copies of the stored entries, newest first.

        Args:
            limit: Maximum number of entries to return; ``None`` returns all.

        Returns:
            A list of entry dicts.
        """
        with self._lock:
            entries = list(self._items.values())[::-1]
        if limit is not None:
            entries = entries[:limit]
        return [{**entry, "factors": [dict(f) for f in entry["factors"]]} for entry in entries]

    def get(self, prediction_id: str) -> dict[str, Any] | None:
        """Return a copy of one entry (used by the chat to ground answers on a stored result).

        Args:
            prediction_id: The entry's ``id``.

        Returns:
            The entry dict, or None if the id is unknown.
        """
        with self._lock:
            entry = self._items.get(prediction_id)
            if entry is None:
                return None
            return {**entry, "factors": [dict(f) for f in entry["factors"]]}

    def delete(self, prediction_id: str) -> bool:
        """Remove one entry.

        Args:
            prediction_id: The entry's ``id``.

        Returns:
            True if the entry existed and was removed, False if the id is unknown.
        """
        with self._lock:
            return self._items.pop(prediction_id, None) is not None

    def clear(self) -> None:
        """Remove every entry (used at start-up and in tests)."""
        with self._lock:
            self._items.clear()

    def __len__(self) -> int:
        """Return the number of stored entries."""
        with self._lock:
            return len(self._items)


#: The process-wide store. The lifespan clears it at start-up and keeps it on ``app.state.history``.
store = HistoryStore()


def record_prediction(summary: Mapping[str, Any]) -> None:
    """Store one result summary in the history.

    Args:
        summary: The output of ``make_summary``; holds no application values.
    """
    store.add(summary)
