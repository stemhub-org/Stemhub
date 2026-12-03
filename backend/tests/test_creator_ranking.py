"""Tests for stemhub.creator_ranking (issue #332): the scores behind the
"trending" and "most viewed" creators of the explore page."""
from __future__ import annotations

import uuid

from stemhub.creator_ranking import (
    MAX_VERSION_POINTS,
    CreatorSignals,
    CreatorSort,
    Recent,
    rank_creators,
    trending_score,
)


def _creator(username: str, **signals) -> CreatorSignals:
    return CreatorSignals(user_id=uuid.uuid4(), username=username, public_project_count=1, **signals)


def _names(creators: list[CreatorSignals]) -> list[str]:
    return [creator.username for creator in creators]


# ── Trending score ──


def test_a_creator_with_no_recent_activity_scores_zero():
    assert trending_score(_creator("quiet", follower_count=500, views_30d=900)) == 0


def test_recent_events_weigh_more_than_older_ones():
    assert trending_score(_creator("a", views=Recent(day=1))) == 1
    assert trending_score(_creator("a", views=Recent(three_days=1))) == 0.5
    assert trending_score(_creator("a", views=Recent(week=1))) == 0.25


def test_a_new_follower_is_worth_five_views_and_a_version_two():
    assert trending_score(_creator("a", new_followers=Recent(day=1))) == 5
    assert trending_score(_creator("a", versions=Recent(day=1))) == 2


def test_pushing_many_versions_cannot_make_a_creator_trend_on_its_own():
    spammer = _creator("spammer", versions=Recent(day=500))
    assert trending_score(spammer) == MAX_VERSION_POINTS

    watched = _creator("watched", views=Recent(day=8), new_followers=Recent(day=1))
    assert _names(rank_creators([spammer, watched], CreatorSort.TRENDING)) == ["watched", "spammer"]


def test_signals_add_up():
    creator = _creator(
        "busy",
        views=Recent(day=4, three_days=2, week=4),  # 4 + 1 + 1
        new_followers=Recent(three_days=2),  # 5
        versions=Recent(week=2),  # 1
    )
    assert trending_score(creator) == 12


# ── Rankings ──


def test_trending_favours_activity_of_this_week_over_a_big_but_quiet_audience():
    star = _creator("star", follower_count=1000, views_30d=2000, views=Recent(week=4))
    rising = _creator("rising", follower_count=3, views_30d=30, views=Recent(day=10), new_followers=Recent(day=3))

    assert _names(rank_creators([star, rising], CreatorSort.TRENDING)) == ["rising", "star"]


def test_trending_prefers_the_same_activity_when_it_is_more_recent():
    today = _creator("today", views=Recent(day=5))
    last_week = _creator("last_week", views=Recent(week=5))

    assert _names(rank_creators([last_week, today], CreatorSort.TRENDING)) == ["today", "last_week"]


def test_most_viewed_ranks_by_views_of_the_last_30_days():
    creators = [
        _creator("few", views_30d=3, follower_count=900),
        _creator("many", views_30d=120),
        _creator("some", views_30d=40, views=Recent(day=40)),
    ]

    assert _names(rank_creators(creators, CreatorSort.MOST_VIEWED)) == ["many", "some", "few"]


def test_ties_are_broken_by_followers_then_the_other_ranking_then_username():
    creators = [
        _creator("zed", views_30d=10),
        _creator("amy", views_30d=10),
        _creator("bob", views_30d=10, follower_count=2),
        _creator("cat", views_30d=10, views=Recent(day=1)),
    ]

    assert _names(rank_creators(creators, CreatorSort.MOST_VIEWED)) == ["bob", "cat", "amy", "zed"]


def test_creators_with_nothing_to_rank_on_come_last_by_followers():
    creators = [
        _creator("new"),
        _creator("known", follower_count=12),
        _creator("active", views_30d=1, views=Recent(week=1)),
    ]

    for sort in CreatorSort:
        assert _names(rank_creators(creators, sort)) == ["active", "known", "new"]


def test_the_order_is_the_same_whatever_order_creators_come_in():
    creators = [_creator(name, views=Recent(day=i % 3)) for i, name in enumerate("abcdefgh")]

    assert rank_creators(creators, CreatorSort.TRENDING) == rank_creators(creators[::-1], CreatorSort.TRENDING)
