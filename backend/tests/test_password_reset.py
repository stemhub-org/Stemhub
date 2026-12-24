"""Forgotten passwords: a link by email, which works once and for 30 minutes,
and answers that never say whether an email has an account."""
from __future__ import annotations

import asyncio
import re
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from pg_helpers import database, requires_postgres
from stemhub import password_reset
from stemhub.auth import router as auth_router
from stemhub.database import get_db
from stemhub.models import LoginAttempt, User, UserSession
from stemhub.security import UNUSABLE_PASSWORD_HASH, create_access_token, get_password_hash, verify_password

EMAIL = "maya@example.com"
NEW_PASSWORD = "a-much-better-one"


def _user(**fields) -> User:
    values = {"password_hash": get_password_hash("the-old-one"), "is_active": True, "is_deleted": False, **fields}
    return User(id=uuid.uuid4(), email=EMAIL, username="maya", **values)


@pytest.fixture(autouse=True)
def outbox(monkeypatch) -> list[tuple[str, str, str]]:
    sent: list[tuple[str, str, str]] = []
    monkeypatch.setattr(password_reset, "can_send_email", lambda: True)
    monkeypatch.setattr(password_reset, "send_email", lambda *email: sent.append(email))
    monkeypatch.setattr(password_reset, "is_password_pwned", AsyncMock(return_value=False))
    return sent


@pytest.fixture(autouse=True)
def limits(monkeypatch) -> AsyncMock:
    limit = AsyncMock()
    monkeypatch.setattr(password_reset, "enforce_rate_limit", limit)
    return limit


def _app(override_db) -> FastAPI:
    app = FastAPI()
    app.include_router(auth_router)
    app.include_router(password_reset.router)
    app.dependency_overrides[get_db] = override_db
    return app


def _client(user: User | None) -> tuple[TestClient, MagicMock]:
    result = MagicMock()
    result.scalars.return_value.first.return_value = user
    db = MagicMock()
    db.execute = AsyncMock(return_value=result)
    db.commit = AsyncMock()

    async def override_db():
        yield db

    return TestClient(_app(override_db)), db


def _token_in(text: str) -> str:
    [token] = set(re.findall(r"/reset-password#token=(\S+)", text))
    return token


def _ask(user: User, outbox: list) -> str:
    client, _ = _client(user)
    assert client.post("/auth/password/forgot", json={"email": EMAIL}).status_code == 200
    return _token_in(outbox[-1][2])


def _reset(client: TestClient, token: str, password: str = NEW_PASSWORD):
    return client.post("/auth/password/reset", json={"token": token, "new_password": password})


def test_a_known_email_gets_a_link_in_both_languages(outbox) -> None:
    token = _ask(_user(), outbox)
    [(to, subject, text)] = outbox
    assert to == EMAIL
    assert "password" in subject
    assert "30 minutes" in text and "mot de passe" in text
    assert text.count(token) == 2


def test_the_answer_never_says_whether_the_email_has_an_account(outbox) -> None:
    answers = []
    for user in (_user(), None, _user(is_active=False), _user(password_hash=UNUSABLE_PASSWORD_HASH)):
        response = _client(user)[0].post("/auth/password/forgot", json={"email": EMAIL})
        answers.append((response.status_code, response.json()))
    assert len({str(answer) for answer in answers}) == 1
    assert len(outbox) == 2


def test_a_google_account_is_told_to_sign_in_with_google(outbox) -> None:
    _client(_user(password_hash=UNUSABLE_PASSWORD_HASH))[0].post("/auth/password/forgot", json={"email": EMAIL})
    [(_, _, text)] = outbox
    assert "Google" in text and "token=" not in text


def test_an_email_that_could_not_go_out_does_not_change_the_answer(monkeypatch, caplog) -> None:
    monkeypatch.setattr(password_reset, "send_email", MagicMock(side_effect=OSError("no route")))
    assert _client(_user())[0].post("/auth/password/forgot", json={"email": EMAIL}).status_code == 200
    assert "Could not send" in caplog.text
    assert EMAIL not in caplog.text


def test_without_an_email_provider_nobody_waits_for_an_email(monkeypatch) -> None:
    monkeypatch.setattr(password_reset, "can_send_email", lambda: False)
    client, db = _client(_user())
    assert client.post("/auth/password/forgot", json={"email": EMAIL}).status_code == 503
    db.execute.assert_not_awaited()


def test_requests_are_limited_by_address_and_by_email(limits) -> None:
    _client(None)[0].post("/auth/password/forgot", json={"email": EMAIL.upper()})
    assert [call.kwargs["key"] for call in limits.await_args_list] == ["testclient", EMAIL]
    limits.side_effect = HTTPException(status_code=429)
    assert _client(None)[0].post("/auth/password/forgot", json={"email": EMAIL}).status_code == 429


def test_the_link_changes_the_password_and_signs_out_everywhere(outbox) -> None:
    user = _user()
    token = _ask(user, outbox)
    client, db = _client(user)
    assert _reset(client, token).status_code == 200
    assert verify_password(NEW_PASSWORD, user.password_hash)
    statements = [str(call.args[0]) for call in db.execute.await_args_list]
    assert "FOR UPDATE" in statements[0]
    assert any("UPDATE user_session SET revoked_at" in sql for sql in statements)
    db.commit.assert_awaited()


def test_a_link_works_once_and_ends_the_others(outbox) -> None:
    user = _user()
    first, second = _ask(user, outbox), _ask(user, outbox)
    client, _ = _client(user)
    assert _reset(client, first).status_code == 200
    for token in (first, second):
        response = _reset(client, token, "yet-another-one")
        assert response.status_code == 400
        assert "no longer works" in response.json()["detail"]
    assert verify_password(NEW_PASSWORD, user.password_hash)


def test_a_link_does_not_outlive_30_minutes_nor_a_change_of_email(monkeypatch, outbox) -> None:
    user = _user()
    token = _ask(user, outbox)
    user.email = "new@example.com"
    assert _reset(_client(user)[0], token).status_code == 400
    monkeypatch.setattr(password_reset, "LINK_LIFETIME", timedelta(seconds=-1))
    user = _user()
    assert _reset(_client(user)[0], _ask(user, outbox)).status_code == 400


def test_nothing_else_is_a_link(outbox) -> None:
    user = _user()
    token = _ask(user, outbox)
    for other in ("", "nonsense", token[:-4] + "AAAA", create_access_token({"sub": str(user.id)})):
        assert _reset(_client(user)[0], other).status_code == 400
    assert _reset(_client(None)[0], token).status_code == 400
    assert _reset(_client(_user(is_active=False))[0], token).status_code == 400
    assert _client(user)[0].get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_the_new_password_follows_the_rules_and_the_link_still_works(monkeypatch, outbox) -> None:
    user = _user()
    token = _ask(user, outbox)
    client, _ = _client(user)
    assert _reset(client, token, "short").status_code == 422
    monkeypatch.setattr(password_reset, "is_password_pwned", AsyncMock(return_value=True))
    assert _reset(client, token).status_code == 400
    monkeypatch.setattr(password_reset, "is_password_pwned", AsyncMock(return_value=False))
    assert _reset(client, token).status_code == 200


@requires_postgres
def test_two_uses_of_a_link_at_once_change_the_password_once(outbox) -> None:
    async def scenario() -> None:
        async with database() as (_, sessions):
            async def override_db():
                async with sessions() as db:
                    yield db

            async with sessions() as db:
                user = _user()
                db.add(user)
                db.add(UserSession(user_id=user.id, expires_at=datetime.now(timezone.utc) + timedelta(days=1)))
                # Locked out by the tries that led here.
                db.add_all(LoginAttempt(email=EMAIL, ip="203.0.113.7", succeeded=False) for _ in range(6))
                await db.commit()
            async with AsyncClient(transport=ASGITransport(app=_app(override_db)), base_url="http://test") as client:
                assert (await client.post("/auth/password/forgot", json={"email": EMAIL})).status_code == 200
                token = _token_in(outbox[-1][2])
                passwords = ["the-first-new-one", "the-second-new-one"]
                answers = await asyncio.gather(
                    *(client.post("/auth/password/reset", json={"token": token, "new_password": p}) for p in passwords)
                )
                assert sorted(answer.status_code for answer in answers) == [200, 400]
                chosen = passwords[[answer.status_code for answer in answers].index(200)]
                async with sessions() as db:
                    assert (await db.execute(select(UserSession.revoked_at))).scalar_one() is not None
                signed_in = await client.post("/auth/login", json={"email": EMAIL, "password": chosen})
                assert signed_in.status_code == 200

    asyncio.run(scenario())
