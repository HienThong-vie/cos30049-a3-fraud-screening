"""The file-analysis pipeline behind ``POST /api/files/analyze`` (H12), run on bytes held in memory.

Steps: ``detect_format`` (extension and content must agree, unsafe containers refused) -> ``parse`` ->
``extract_records`` (coerced and validated per field) -> ONE ``score_records`` batch for all valid records,
labelled with ``label_for`` as ``POST /api/predict`` does -> ONE ``explain_many`` call for the
``MAX_FACTOR_ROWS`` highest scores -> ``find_signals`` -> ``build_steps`` -> ``summarise``.

The analysis result holds counts, scores, labels, field names and locations, never a cell value or a sentence
of the file. ``import_file`` (``POST /api/files/import``, H13) runs the same steps for a CSV or XLSX file and
also returns each scored row's coerced values, to the uploader only, so the form can be filled (D23). Nothing
is written to disk, logged or added to the prediction history (NFR004).
"""

from __future__ import annotations

import re
import secrets
from collections import Counter
from datetime import datetime, timezone
from pathlib import PurePath
from typing import Any

from app.services.chat.backend import FraudLMBackend, FraudLMStatus
from app.services.chat.templates import DISCLAIMER
from app.services.explain import explain_many, factors_from
from app.services.files.detect import FileRejected, detect_format
from app.services.files.limits import (
    MAX_COMMON_FACTORS,
    MAX_FACTOR_ROWS,
    MAX_INVALID_ROWS,
    MAX_ROWS_RETURNED,
    ROW_FACTORS,
)
from app.services.files.parsers import ParsedFile, parse
from app.services.files.playbook import build_steps
from app.services.files.records import RecordSet, extract_records, table_text
from app.services.files.signals import find_signals
from app.services.files.summary import summarise, template_summary
from app.services.scoring import DISPLAY_DECIMALS, LABEL_REVIEW, NOTICE, label_for
from model.bundle import PROTECTED_FIELDS, LoadedModel, score_records

#: Below this many characters of other text, a file with records is "applications" rather than "mixed".
LITTLE_TEXT = 200
#: Entry added to ``ignored_columns`` when the text mentions a protected topic (OOS07).
PROTECTED_TEXT_ENTRY = {
    "name": "Mentions of age, income or employment",
    "reason": "protected",
    "note": "Protected attribute: never collected or used as a reason.",
}


def safe_name(filename: str) -> str:
    """The file's base name for the response: no folders, no control characters, at most 120 characters."""
    base = PurePath((filename or "").replace("\\", "/")).name
    base = re.sub(r"[\x00-\x1f\x7f]", "", base).strip() or "file"
    return base if len(base) <= 120 else base[:117] + "..."


def _content(parsed: ParsedFile, records: RecordSet) -> dict[str, Any]:
    """The ``content`` block: kind, text size, headings, table and formula counts, key-value lines."""
    other_text = max(parsed.text_chars - records.key_value_chars, 0)
    if records.has_sources:
        kind = "applications" if other_text < LITTLE_TEXT else "mixed"
    elif parsed.text_chars or parsed.tables:
        kind = "document"
    else:
        kind = "empty"
    return {
        "kind": kind,
        "text_chars": parsed.text_chars,
        "headings": parsed.headings[:20],
        "tables": len(parsed.tables),
        "formulas": len(parsed.formulas),
        "key_value_lines": records.key_value_lines,
    }


def _applications(
    model: LoadedModel, records: RecordSet, fpr_budget: float, keep_values: bool = False
) -> dict[str, Any] | None:
    """Score, label and explain the records; None when no table or key-value block maps to the model.

    ``keep_values`` keeps each row's coerced fields as ``row["application"]`` (the import endpoint only).
    """
    if not records.has_sources:
        return None
    threshold = model.threshold(fpr_budget)
    rows: list[dict[str, Any]] = []
    if records.records:
        scores = score_records(model, [record.application for record in records.records])
        rows = [
            {"row": record.row, "where": record.where, "score": float(score),
             "label": label_for(float(score), threshold), "factors": [], "_application": record.application}
            for record, score in zip(records.records, scores)
        ]
        # Highest model score first; stable, so equal scores keep file order.
        rows.sort(key=lambda item: item["score"], reverse=True)
        top = rows[:MAX_FACTOR_ROWS]
        for row, explanation in zip(top, explain_many(model, [item["_application"] for item in top])):
            row["factors"] = factors_from(explanation, ROW_FACTORS)
    for row in rows:
        application = row.pop("_application")
        # Analysis drops the values: its response never carries input values (NFR004). Import keeps them
        # for the uploader's own browser only (D23).
        if keep_values:
            row["application"] = application

    review_rows = [row for row in rows if row["label"] == LABEL_REVIEW]
    counts: Counter[str] = Counter()
    labels: dict[str, str] = {}
    for row in review_rows:
        for factor in row["factors"]:
            if factor["direction"] == "increases":
                counts[factor["field"]] += 1
                labels[factor["field"]] = factor["label"]
    common = [
        {"field": name, "label": labels[name], "direction": "increases", "rows": count}
        for name, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:MAX_COMMON_FACTORS]
    ]
    # Defence in depth for OOS07, as in explain.factors_from.
    if any(item["field"] in PROTECTED_FIELDS for item in common):
        raise RuntimeError("A protected attribute appeared among the common factors")

    return {
        "found": records.found,
        "scored": len(rows),
        "needs_review": len(review_rows),
        "below_threshold": len(rows) - len(review_rows),
        "fpr_budget": float(fpr_budget),
        "threshold": round(threshold, DISPLAY_DECIMALS),
        "rows": rows[:MAX_ROWS_RETURNED],
        "rows_truncated": len(rows) > MAX_ROWS_RETURNED,
        "invalid_count": len(records.invalid),
        "invalid_rows": [
            {"row": item.row, "where": item.where, "errors": item.errors} for item in records.invalid[:MAX_INVALID_ROWS]
        ],
        "common_factors": common,
    }


def _file_info(fmt: str, filename: str, data: bytes, parsed: ParsedFile) -> dict[str, Any]:
    """The ``file`` block of a response: safe name, format, size and page/sheet/slide counts."""
    return {
        "name": safe_name(filename),
        "format": fmt,
        "size_bytes": len(data),
        "pages": parsed.pages,
        "sheets": parsed.sheets,
        "slides": parsed.slides,
        "title": parsed.title,
    }


def analyse_file(
    data: bytes,
    filename: str,
    fpr_budget: float,
    model: LoadedModel,
    *,
    question: str | None = None,
    fraudlm_enabled: bool = False,
    backend: FraudLMBackend | None = None,
    backend_status: FraudLMStatus | None = None,
) -> dict[str, Any]:
    """Analyse one uploaded file (at most ``MAX_BYTES``) and return the response body.

    ``question`` only picks a fixed refusal sentence and is never sent to the language model. Raises
    ``FileRejected`` for a file that cannot be analysed (413, 415 or 422 at the route).
    """
    fmt = detect_format(filename, data)
    parsed = parse(fmt, data)
    records = extract_records(parsed)
    applications = _applications(model, records, fpr_budget)

    signals, protected_mentions = find_signals(parsed.blocks + table_text(parsed))
    ignored = list(records.ignored.values())
    if protected_mentions:
        ignored.append(dict(PROTECTED_TEXT_ENTRY))

    steps = build_steps(
        applications["common_factors"] if applications else [],
        signals,
        invalid_count=records.found - len(records.records),
        found=records.found,
    )
    template = template_summary(applications, signals, truncated=records.truncated, question=question)
    # FraudLM only rewrites scored results: with no scored record it has no facts to add, it made up a model
    # score for a file that had none, and the analyst waited ~15 s for a reply the guard then refused.
    use_model = fraudlm_enabled and bool(applications and applications["scored"])
    summary = summarise(template, fraudlm_enabled=use_model, backend=backend, backend_status=backend_status)

    return {
        "id": "f_" + secrets.token_hex(6),  # random, non-sequential
        "analysed_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "file": _file_info(fmt, filename, data, parsed),
        "content": _content(parsed, records),
        "applications": applications,
        "ignored_columns": ignored,
        "signals": [signal.to_dict() for signal in signals],
        "steps": steps,
        "summary": summary.to_dict(),
        "notice": NOTICE,
        "disclaimer": DISCLAIMER,
    }


def import_file(data: bytes, filename: str, fpr_budget: float, model: LoadedModel) -> dict[str, Any]:
    """Read a CSV or XLSX file and score its records, returning each row's values so the form can be filled.

    Same pipeline as ``analyse_file`` without signals, steps or a summary. Raises ``FileRejected`` for a file
    that is not CSV or XLSX (415) or cannot be read (413 or 422 at the route).
    """
    if PurePath((filename or "").replace("\\", "/")).suffix.lower() not in (".csv", ".xlsx"):
        raise FileRejected(
            415, "UNSUPPORTED_FILE_TYPE", "Import takes a CSV or XLSX file. Attach other files in the assistant."
        )
    fmt = detect_format(filename, data)
    parsed = parse(fmt, data)
    records = extract_records(parsed)
    return {
        "file": _file_info(fmt, filename, data, parsed),
        "applications": _applications(model, records, fpr_budget, keep_values=True),
        "truncated": records.truncated,
        "ignored_columns": list(records.ignored.values()),
        "notice": NOTICE,
    }
