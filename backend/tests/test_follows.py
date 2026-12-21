"""Tests for stemhub.follows (issue #352): the queries behind public profiles
and following.

No Postgres here: like test_creator_signals.py, they check the compiled SQL.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.dialects import postgresql

from stemhub.follows import (
    find_visible_user_query,
    follow_statement,
    followers_query,
    following_query,
    profile_counts_query,
    public_projects_query,
)

NOW = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)
USER_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
OTHER_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")
VISIBLE = "users.is_active = true AND users.is_deleted = false"


def _sql(statement) -> str:
    compiled = statement.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    return " ".join(str(compiled).split())


def test_lookup_is_case_insensitive_and_skips_hidden_users():
    sql = _sql(find_visible_user_query("Maya"))

    assert "lower(users.username) = lower('Maya')" in sql
    assert VISIBLE in sql


def test_followers_list_skips_hidden_followers():
    sql = _sql(followers_query(USER_ID))

    assert "user_follow.followed_id = '11111111-1111-1111-1111-111111111111'" in sql
    assert "JOIN user_follow ON user_follow.follower_id = users.id" in sql
    assert VISIBLE in sql
    assert "ORDER BY user_follow.created_at DESC, users.username" in sql


def test_following_list_skips_hidden_accounts():
    sql = _sql(following_query(USER_ID))

    assert "user_follow.follower_id = '11111111-1111-1111-1111-111111111111'" in sql
    assert "JOIN user_follow ON user_follow.followed_id = users.id" in sql
    assert VISIBLE in sql


def test_public_projects_only():
    sql = _sql(public_projects_query(USER_ID))

    assert "project.owner_id = '11111111-1111-1111-1111-111111111111'" in sql
    assert "project.is_public = true AND project.is_deleted = false" in sql
    assert "ORDER BY project.created_at DESC" in sql


def test_counts_are_counted_over_the_list_queries():
    counts = _sql(profile_counts_query(USER_ID, NOW))

    for listing in (followers_query(USER_ID), following_query(USER_ID), public_projects_query(USER_ID)):
        # The subquery renames its columns (users.id AS id): compare the
        # part that decides which rows are counted, FROM ... WHERE ...
        rows = _sql(listing.order_by(None)).split(" FROM ", 1)[1]
        assert f"FROM {rows})" in counts


def test_new_followers_count_the_last_24_hours():
    assert "user_follow.created_at >= '2026-12-20 12:00:00+00:00'" in _sql(profile_counts_query(USER_ID, NOW))


def test_follow_twice_is_a_no_op():
    sql = _sql(follow_statement(USER_ID, OTHER_ID))

    assert sql.startswith("INSERT INTO user_follow")
    assert "ON CONFLICT (follower_id, followed_id) DO NOTHING" in sql
