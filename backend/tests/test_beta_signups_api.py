"""POST /beta-signups puts a producer on the beta pre-registration list."""
from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

from stemhub.database import get_db
from stemhub.routers import beta
from stemhub.validation_errors import install_validation_error_handler

SIGNUP = {"email": "Mabe@Example.com ", "daw": "fl_studio", "level": "semi_pro", "accept_privacy": True}


@pytest.fixture
def db() -> MagicMock:
    session = MagicMock()
    session.execute = AsyncMock()
    session.commit = AsyncMock()
    return session


@pytest.fixture
def limiter(monkeypatch) -> AsyncMock:
    allowed = AsyncMock(return_value=None)
    monkeypatch.setattr(beta, "enforce_rate_limit", allowed)
    return allowed


def _client(db: MagicMock) -> TestClient:
    app = FastAPI()
    app.include_router(beta.router)
    install_validation_error_handler(app)

    async def override_db():
        yield db

    app.dependency_overrides[get_db] = override_db
    return TestClient(app)


def _inserted(db: MagicMock) -> dict[str, Any]:
    statement = db.execute.await_args.args[0]
    return {column.key: value.value for column, value in statement._values.items()}


def test_a_signup_is_stored_with_its_email_in_lowercase(db, limiter) -> None:
    response = _client(db).post("/beta-signups", json={**SIGNUP, "message": "  J'ai 40 versions du même .flp  "})

    assert response.status_code == 201
    assert response.json() == {"status": "registered"}
    assert _inserted(db) == {
        "email": "mabe@example.com",
        "daw": "fl_studio",
        "level": "semi_pro",
        "message": "J'ai 40 versions du même .flp",
    }
    db.commit.assert_awaited_once()


def test_signing_up_again_is_ignored_and_answered_the_same(db, limiter) -> None:
    _client(db).post("/beta-signups", json=SIGNUP)

    statement = db.execute.await_args.args[0]
    assert "ON CONFLICT DO NOTHING" in str(statement.compile(dialect=postgresql.dialect()))


def test_a_blank_message_is_not_stored(db, limiter) -> None:
    _client(db).post("/beta-signups", json={**SIGNUP, "message": "   "})

    assert _inserted(db)["message"] is None


def test_every_attempt_counts_towards_the_limit_of_the_network(db, limiter) -> None:
    _client(db).post("/beta-signups", json=SIGNUP)

    limiter.assert_awaited_once()
    assert limiter.await_args.kwargs["action"] == "beta_signup"
    assert limiter.await_args.kwargs["key"] == "testclient"


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"accept_privacy": False}, "accept_privacy"),
        ({"email": "not-an-email"}, "email"),
        ({"daw": "garageband"}, "daw"),
        ({"level": "legend"}, "level"),
        ({"message": "x" * 1001}, "message"),
    ],
)
def test_invalid_signups_are_refused_before_touching_the_list(db, limiter, change, field) -> None:
    response = _client(db).post("/beta-signups", json={**SIGNUP, **change})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", field]
    db.execute.assert_not_awaited()
