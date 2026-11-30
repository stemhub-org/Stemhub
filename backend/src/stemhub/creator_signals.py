"""Loads from the database what creator_ranking.py ranks creators on.

One query, one row per creator who has a public project: the counts are
aggregated by Postgres, only the scoring and the sort happen in Python.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import Select, and_, false, func, select, true
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.elements import ColumnElement

from .creator_ranking import MOST_VIEWED_WINDOW, TRENDING_BUCKETS, TRENDING_WINDOW, CreatorSignals, Recent
from .models import Branch, Project, ProjectView, User, UserFollow, Version

_BUCKETS = ("day", "three_days", "week")


def _bucket_counts(at: ColumnElement, now: datetime) -> list[ColumnElement]:
    """count(*) of the rows falling in each trending bucket, labelled
    day, three_days and week."""
    bounds = [now - age for age, _ in TRENDING_BUCKETS]
    # The first bucket has no upper bound: something dated a little in the
    # future (clock skew between servers) still counts as today.
    conditions = [at >= bounds[0]] + [and_(at < newer, at >= older) for newer, older in zip(bounds, bounds[1:])]
    return [func.count().filter(condition).label(name) for name, condition in zip(_BUCKETS, conditions)]


def creator_signals_query(now: datetime) -> Select:
    public = (
        select(Project.id, Project.owner_id)
        .where(Project.is_public == true(), Project.is_deleted == false())
        .subquery("public_project")
    )
    projects = (
        select(public.c.owner_id, func.count().label("public_project_count"))
        .group_by(public.c.owner_id)
        .subquery("projects")
    )
    views = (
        select(public.c.owner_id, func.count().label("views_30d"), *_bucket_counts(ProjectView.viewed_at, now))
        .select_from(ProjectView)
        .join(public, public.c.id == ProjectView.project_id)
        .where(ProjectView.viewed_at >= now - MOST_VIEWED_WINDOW)
        .group_by(public.c.owner_id)
        .subquery("views")
    )
    follows = (
        select(
            UserFollow.followed_id.label("owner_id"),
            func.count().label("follower_count"),
            *_bucket_counts(UserFollow.created_at, now),
        )
        .group_by(UserFollow.followed_id)
        .subquery("follows")
    )
    versions = (
        select(public.c.owner_id, *_bucket_counts(Version.created_at, now))
        .select_from(Version)
        .join(Branch, Branch.id == Version.branch_id)
        .join(public, public.c.id == Branch.project_id)
        .where(
            Version.is_deleted == false(),
            Branch.is_deleted == false(),
            Version.created_at >= now - TRENDING_WINDOW,
        )
        .group_by(public.c.owner_id)
        .subquery("versions")
    )

    def counts(subquery, *names: str) -> list[ColumnElement]:
        return [func.coalesce(subquery.c[name], 0).label(f"{subquery.name}_{name}") for name in names]

    return (
        select(
            User,
            projects.c.public_project_count,
            *counts(follows, "follower_count", *_BUCKETS),
            *counts(views, "views_30d", *_BUCKETS),
            *counts(versions, *_BUCKETS),
        )
        .join(projects, projects.c.owner_id == User.id)
        .outerjoin(views, views.c.owner_id == User.id)
        .outerjoin(follows, follows.c.owner_id == User.id)
        .outerjoin(versions, versions.c.owner_id == User.id)
        .where(User.is_active == true(), User.is_deleted == false())
    )


def signals_from_row(row) -> CreatorSignals:
    user = row[0]
    values = row._mapping

    def recent(prefix: str) -> Recent:
        return Recent(*(int(values[f"{prefix}_{name}"]) for name in _BUCKETS))

    return CreatorSignals(
        user_id=user.id,
        username=user.username,
        public_project_count=int(values["public_project_count"]),
        follower_count=int(values["follows_follower_count"]),
        views_30d=int(values["views_views_30d"]),
        views=recent("views"),
        new_followers=recent("follows"),
        versions=recent("versions"),
    )


async def load_creator_signals(db: AsyncSession, now: datetime) -> list[tuple[User, CreatorSignals]]:
    result = await db.execute(creator_signals_query(now))
    return [(row[0], signals_from_row(row)) for row in result.all()]
