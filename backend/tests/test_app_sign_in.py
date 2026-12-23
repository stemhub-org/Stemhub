"""Signing the desktop app in from the browser: the browser gets a short code
for the app that asked, and only that app can exchange it for a session."""
from __future__ import annotations

import base64
import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import jwt
import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from stemhub import app_sign_in
from stemhub.auth import REMEMBERED_SESSION_LIFETIME, get_current_user, router as auth_router
from stemhub.database import get_db
from stemhub.models import User, UserSession
from stemhub.security import ALGORITHM, SECRET_KEY, create_access_token

VERIFIER = "v" * 43
SESSION_ID = uuid.uuid4()


def _challenge(verifier: str = VERIFIER) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")


def _user() -> User:
    return User(id=uuid.uuid4(), email="maya@example.com", username="maya", password_hash="x", is_active=True, is_deleted=False)


@pytest.fixture(autouse=True)
def limits(monkeypatch) -> AsyncMock:
    limit = AsyncMock()
    monkeypatch.setattr(app_sign_in, "enforce_rate_limit", limit)
    return limit


def _client(found: User | None, *, signed_in: User | None = None) -> tuple[TestClient, MagicMock]:
    result = MagicMock()
    result.scalars.return_value.first.return_value = found
    db = MagicMock()
    db.execute = AsyncMock(return_value=result)
    db.commit = AsyncMock()
    app = FastAPI()
    app.include_router(auth_router)
    app.include_router(app_sign_in.router)

    async def override_db():
        yield db

    app.dependency_overrides[get_db] = override_db
    if signed_in:

        def current_user(request: Request) -> User:
            request.state.session_id = SESSION_ID
            return signed_in

        app.dependency_overrides[get_current_user] = current_user
    return TestClient(app), db


def _code(user: User, challenge: str | None = None) -> str:
    client, _ = _client(None, signed_in=user)
    response = client.post("/auth/app/code", json={"challenge": challenge or _challenge()})
    assert response.status_code == 200
    return response.json()["code"]


def _exchange(client: TestClient, code: str, verifier: str = VERIFIER):
    return client.post("/auth/app/token", json={"code": code, "verifier": verifier})


def test_the_app_that_asked_gets_a_session_of_30_days() -> None:
    user = _user()
    client, db = _client(user)
    response = _exchange(client, _code(user))
    assert response.status_code == 200
    claims = jwt.decode(response.json()["access_token"], SECRET_KEY, algorithms=[ALGORITHM])
    [session] = [call.args[0] for call in db.add.call_args_list if isinstance(call.args[0], UserSession)]
    assert (claims["sub"], claims["sid"], session.user_id) == (user.email, str(session.id), user.id)
    assert abs(session.expires_at - datetime.now(timezone.utc) - REMEMBERED_SESSION_LIFETIME) < timedelta(minutes=1)
    # It is the app's: the browser that asked for the code keeps its own.
    assert "set-cookie" not in response.headers


def test_another_app_cannot_use_the_code() -> None:
    user = _user()
    client, db = _client(user)
    response = _exchange(client, _code(user), verifier="w" * 43)
    assert response.status_code == 400
    db.add.assert_not_called()


def test_the_code_only_works_for_two_minutes(monkeypatch) -> None:
    user = _user()
    monkeypatch.setattr(app_sign_in, "CODE_LIFETIME", timedelta(seconds=-1))
    code = _code(user)
    client, db = _client(user)
    assert _exchange(client, code).status_code == 400
    db.execute.assert_not_awaited()


def test_someone_who_left_or_was_deactivated_meanwhile_is_refused() -> None:
    client, db = _client(None)
    assert _exchange(client, _code(_user())).status_code == 400
    db.add.assert_not_called()
    sql = str(db.execute.await_args.args[0])
    assert "users.is_active" in sql and "users.is_deleted" in sql


def test_the_code_ends_with_the_browser_session_that_got_it() -> None:
    client, db = _client(None)
    assert _exchange(client, _code(_user())).status_code == 400
    query = db.execute.await_args.args[0].compile()
    assert "user_session.revoked_at IS NULL" in str(query) and "user_session.expires_at >" in str(query)
    assert SESSION_ID in query.params.values()


def test_a_code_is_no_session_and_a_session_is_no_code() -> None:
    user = _user()
    client, db = _client(user)
    code = _code(user)
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {code}"}).status_code == 401
    assert _exchange(client, create_access_token({"sub": user.email, "sid": str(uuid.uuid4())})).status_code == 400
    assert _exchange(client, "not-a-code").status_code == 400
    db.add.assert_not_called()


def test_only_a_signed_in_user_gets_a_code() -> None:
    client, _ = _client(None)
    assert client.post("/auth/app/code", json={"challenge": _challenge()}).status_code == 401


@pytest.mark.parametrize("challenge", ["", "short", "a" * 44, "a" * 42 + "=", "a" * 42 + "\n"])
def test_a_challenge_is_a_sha256(challenge: str) -> None:
    client, _ = _client(None, signed_in=_user())
    assert client.post("/auth/app/code", json={"challenge": challenge}).status_code == 422


def test_exchanges_are_limited_by_address(limits: AsyncMock) -> None:
    client, _ = _client(None)
    _exchange(client, "not-a-code")
    assert limits.await_args.kwargs["key"] == "testclient"
