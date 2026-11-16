"""Shared pytest fixtures for the back-end tests."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services import history


@pytest.fixture
def client() -> Iterator[TestClient]:
    """Provide a TestClient that runs the app's lifespan.

    Yields:
        A ``TestClient`` bound to a freshly built application.
    """
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def empty_history() -> None:
    """Start every test in every module with an empty in-memory history (NFR004)."""
    history.store.clear()
