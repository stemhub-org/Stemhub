"""Tests for the /users routes (issue #352): public profiles, their lists,
follow and unfollow.

The queries are tested in test_follows.py; here the stemhub.follows loaders
are replaced by in-memory fakes, like test_explore_producers_api.py does.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

from stemhub import follows
from stemhub.auth import get_current_user
from stemhub.database import get_db
from stemhub.follows import ProfileCounts
from stemhub.models import Project
from stemhub.routers.users import router as users_router

NOW = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)


def _user(username: str) -> SimpleNamespace:
    return SimpleNamespace(
        id=uuid.uuid4(), username=username, email=f"{username}@example.com", avatar_url=None,
        bio=f"{username} bio", location="Paris", website="https://example.com", genres=["house"],
        created_at=NOW, is_active=True, is_admin=False,
    )


VIEWER = _user("me")
MAYA = _user("maya")
FAN = _user("fan")
VISIBLE_USERS = {"me": VIEWER, "maya": MAYA, "fan": FAN}  # "ghost" is deleted or inactive
TRACK = SimpleNamespace(
    id=uuid.uuid4(), name="Night drive", description=None, category="General", tags=["house"],
    like_count=4, created_at=NOW,
)


class FakeDb:
    """Records the statements the routes run themselves (follow, unfollow)."""

    def __init__(self) -> None:
        self.statements: list = []
        self.commits = 0

    async def execute(self, statement):
        self.statements.append(statement)

    async def commit(self) -> None:
        self.commits += 1


@pytest.fixture
def db() -> FakeDb:
    return FakeDb()


@pytest.fixture
def client(monkeypatch, db) -> TestClient:
    async def find_visible_user(_db, username):
        return VISIBLE_USERS.get(username.lower())

    async def load_profile_counts(_db, user_id, now):
        assert now.tzinfo is not None
        return ProfileCounts(follower_count=3, following_count=2, new_followers_24h=1, public_project_count=1)

    async def is_following(_db, follower_id, followed_id):
        return follower_id == VIEWER.id and followed_id == MAYA.id

    async def load_page(_db, query, limit, offset):
        if query.column_descriptions[0]["entity"] is Project:
            return [(TRACK,)]
        return [(FAN, NOW)]

    monkeypatch.setattr(follows, "find_visible_user", find_visible_user)
    monkeypatch.setattr(follows, "load_profile_counts", load_profile_counts)
    monkeypatch.setattr(follows, "is_following", is_following)
    monkeypatch.setattr(follows, "load_page", load_page)

    app = FastAPI()
    app.include_router(users_router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: VIEWER
    return TestClient(app)


def test_profile_has_counts_and_no_private_fields(client):
    response = client.get("/users/maya")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["id"] == str(MAYA.id)
    assert body["follower_count"] == 3
    assert body["following_count"] == 2
    assert body["new_followers_24h"] == 1
    assert body["public_project_count"] == 1
    assert body["is_following"] is True
    assert {"email", "is_admin", "is_active"}.isdisjoint(body)


def test_profile_lookup_ignores_case(client):
    assert client.get("/users/Maya").json()["username"] == "maya"


@pytest.mark.parametrize("path", ["", "/projects", "/followers", "/following"])
def test_hidden_or_unknown_user_is_404(client, path):
    assert client.get(f"/users/ghost{path}").status_code == 404


def test_followers_list_carries_ids_and_dates(client):
    response = client.get("/users/maya/followers")

    assert response.status_code == 200, response.text
    assert response.json() == [
        {"id": str(FAN.id), "username": "fan", "avatar_url": None, "followed_at": "2026-12-21T12:00:00Z"}
    ]


def test_following_list_has_the_same_shape(client):
    assert client.get("/users/maya/following").json()[0]["username"] == "fan"


def test_projects_list_uses_explore_shape(client):
    response = client.get("/users/maya/projects")

    assert response.status_code == 200, response.text
    project = response.json()[0]
    assert project["name"] == "Night drive"
    assert project["owner"] == {"id": str(MAYA.id), "username": "maya"}


@pytest.mark.parametrize("limit", [0, 101])
def test_limit_out_of_range_is_422(client, limit):
    assert client.get(f"/users/maya/followers?limit={limit}").status_code == 422


def _sql(statement) -> str:
    return str(statement.compile(dialect=postgresql.dialect()))


def test_follow_is_idempotent(client, db):
    assert client.put("/users/maya/follow").status_code == 204
    assert client.put("/users/Maya/follow").status_code == 204

    assert db.commits == 2
    assert all("ON CONFLICT (follower_id, followed_id) DO NOTHING" in _sql(s) for s in db.statements)


def test_cannot_follow_yourself(client, db):
    response = client.put("/users/me/follow")

    assert response.status_code == 400
    assert response.json()["detail"] == "You can't follow yourself."
    assert db.statements == []


def test_following_a_hidden_account_is_404_and_writes_nothing(client, db):
    assert client.put("/users/ghost/follow").status_code == 404
    assert db.statements == []
    assert db.commits == 0


def test_unfollow_deletes_the_follow(client, db):
    assert client.delete("/users/maya/follow").status_code == 204

    assert db.commits == 1
    assert _sql(db.statements[0]).startswith("DELETE FROM user_follow")


def test_unfollow_when_not_following_is_204(client):
    # The fake database deletes nothing, as when there was no follow.
    assert client.delete("/users/fan/follow").status_code == 204


def test_unfollowing_a_hidden_account_is_404(client):
    assert client.delete("/users/ghost/follow").status_code == 404
