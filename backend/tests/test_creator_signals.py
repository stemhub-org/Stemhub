"""Tests for stemhub.creator_signals (issue #332): the query feeding the
creator rankings, and how its rows become CreatorSignals.

The tests have no Postgres: they check the compiled SQL and the mapping.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

from sqlalchemy.dialects import postgresql

from stemhub.creator_ranking import Recent
from stemhub.creator_signals import creator_signals_query, signals_from_row

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)


def _sql() -> str:
    query = creator_signals_query(NOW)
    return " ".join(str(query.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})).split())


def test_only_active_creators_with_a_public_project_are_ranked():
    sql = _sql()

    assert "project.is_public = true AND project.is_deleted = false" in sql
    assert "JOIN (SELECT public_project.owner_id" in sql  # inner join: no public project, no rank
    assert "users.is_active = true AND users.is_deleted = false" in sql


def test_views_count_over_30_days_and_versions_over_7():
    sql = _sql()

    assert "project_view.viewed_at >= '2026-10-31 12:00:00+00:00'" in sql
    assert "version.created_at >= '2026-11-23 12:00:00+00:00'" in sql
    assert "version.is_deleted = false AND branch.is_deleted = false" in sql


def test_events_are_split_in_age_buckets():
    sql = _sql()

    assert "count(*) FILTER (WHERE project_view.viewed_at >= '2026-11-29 12:00:00+00:00') AS day" in sql
    assert (
        "count(*) FILTER (WHERE project_view.viewed_at < '2026-11-29 12:00:00+00:00'"
        " AND project_view.viewed_at >= '2026-11-27 12:00:00+00:00') AS three_days"
    ) in sql
    assert (
        "count(*) FILTER (WHERE user_follow.created_at < '2026-11-27 12:00:00+00:00'"
        " AND user_follow.created_at >= '2026-11-23 12:00:00+00:00') AS week"
    ) in sql


class _Row(tuple):
    """What Result.all() yields: indexable, with a _mapping by label."""

    def __new__(cls, user, values):
        row = super().__new__(cls, (user, *values.values()))
        row._mapping = {"User": user, **values}
        return row


def test_a_row_becomes_the_signals_of_its_creator():
    user = SimpleNamespace(id=uuid.uuid4(), username="lea")
    row = _Row(user, {
        "public_project_count": 2,
        "follows_follower_count": 40, "follows_day": 1, "follows_three_days": 0, "follows_week": 3,
        "views_views_30d": 90, "views_day": 5, "views_three_days": 6, "views_week": 7,
        "versions_day": 0, "versions_three_days": 2, "versions_week": 0,
    })

    signals = signals_from_row(row)

    assert signals.user_id == user.id and signals.username == "lea"
    assert signals.public_project_count == 2
    assert signals.follower_count == 40
    assert signals.views_30d == 90
    assert signals.views == Recent(5, 6, 7)
    assert signals.new_followers == Recent(1, 0, 3)
    assert signals.versions == Recent(0, 2, 0)
