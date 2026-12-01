"""Shared helpers for the file-analysis tests (H12): sample builders and an upload call.

The sample builders live in ``scripts/make_file_samples.py`` (the script that writes ``docs/samples/``), so
the tests build exactly the same files in memory with the same libraries.
"""

from __future__ import annotations

import importlib.util
import json
from functools import lru_cache
from pathlib import Path
from types import ModuleType
from typing import Any

from fastapi.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
FIXTURES = Path(__file__).resolve().parent / "fixtures"
ANALYZE = "/api/files/analyze"


@lru_cache(maxsize=1)
def samples() -> ModuleType:
    """Import ``scripts/make_file_samples.py`` (the scripts folder is not a package)."""
    spec = importlib.util.spec_from_file_location("make_file_samples", BACKEND / "scripts" / "make_file_samples.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@lru_cache(maxsize=1)
def reference_cases() -> list[dict[str, Any]]:
    """The ten valid H02 reference cases with their expected scores and labels."""
    return json.loads((FIXTURES / "reference_cases.json").read_text(encoding="utf-8"))["valid"]


def cases() -> list[dict[str, Any]]:
    """The ``application`` objects of the ten valid reference cases."""
    return [case["application"] for case in reference_cases()]


def all_samples() -> dict[str, bytes]:
    """File name -> bytes for the seven sample files."""
    module = samples()
    return {name: builder(cases()) for name, builder in module.SAMPLES.items()}


def upload(client: TestClient, name: str, data: bytes, **form: str):
    """POST one file (and optional form fields) to ``/api/files/analyze``."""
    return client.post(ANALYZE, files={"file": (name, data, "application/octet-stream")}, data=form)
