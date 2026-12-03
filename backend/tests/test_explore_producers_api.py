"""Tests for GET /explore/producers (issue #332): ranking modes, the numbers
returned with each creator, pagination and validation."""
from __future__ import annotations

import uuid
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from stemhub.creator_ranking import CreatorSignals, Recent
from stemhub.database import get_db
from stemhub.routers import explore
from stemhub.routers.explore import router as explore_router


def _creator(username: str, **signals) -> tuple[SimpleNamespace, CreatorSignals]:
    user = SimpleNamespace(id=uuid.uuid4(), username=username, avatar_url=None, bio=f"{username} bio", genres=["house"])
    return user, CreatorSignals(user_id=user.id, username=username, public_project_count=1, **signals)


CREATORS = [
    _creator("veteran", follower_count=300, views_30d=250, views=Recent(week=2)),
    _creator("rising", follower_count=4, views_30d=40, views=Recent(day=12), new_followers=Recent(day=2),
             versions=Recent(three_days=3)),
    _creator("newcomer"),
]


@pytest.fixture
def client(monkeypatch) -> TestClient:
    async def load(db, now):
        assert now.tzinfo is not None
        return CREATORS

    monkeypatch.setattr(explore, "load_creator_signals", load)
    app = FastAPI()
    app.include_router(explore_router)
    app.dependency_overrides[get_db] = lambda: None
    return TestClient(app)


def _names(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [creator["username"] for creator in response.json()]


def test_creators_are_trending_first_by_default(client):
    assert _names(client.get("/explore/producers")) == ["rising", "veteran", "newcomer"]


def test_creators_can_be_ranked_by_views(client):
    assert _names(client.get("/explore/producers?sort=most_viewed")) == ["veteran", "rising", "newcomer"]


def test_each_creator_comes_with_what_their_rank_is_based_on(client):
    rising = client.get("/explore/producers").json()[0]

    assert rising == {
        "id": str(CREATORS[1][0].id),
        "username": "rising",
        "avatar_url": None,
        "bio": "rising bio",
        "genres": ["house"],
        "follower_count": 4,
        "public_project_count": 1,
        "views_30d": 40,
        "views_7d": 12,
        "new_followers_7d": 2,
        "versions_7d": 3,
        "trending_score": 25.0,  # 12 views + 2 followers x 5 + 3 versions x 2 x 0.5
    }


def test_creators_are_paginated_after_ranking(client):
    assert _names(client.get("/explore/producers?limit=1&offset=1")) == ["veteran"]
    assert _names(client.get("/explore/producers?offset=3")) == []


@pytest.mark.parametrize("query", ["sort=popular", "limit=0", "limit=101", "offset=-1"])
def test_invalid_parameters_are_rejected(client, query):
    assert client.get(f"/explore/producers?{query}").status_code == 422
