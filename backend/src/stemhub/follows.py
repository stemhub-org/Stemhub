"""Queries behind public producer profiles and following (issue #352).

A user is visible when their account is active and not deleted. Hidden users
have no profile and are never listed or counted, on either side of a follow.

Each count is a count(*) over the query that builds the matching list, so a
profile's counts and its lists can't disagree.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import Select, and_, delete, exists, false, func, select, true
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from .models import Project, User, UserFollow

# The "+N" shown on a profile: followers gained over this window.
NEW_FOLLOWER_WINDOW = timedelta(hours=24)

_VISIBLE = and_(User.is_active == true(), User.is_deleted == false())


@dataclass(frozen=True)
class ProfileCounts:
    follower_count: int
    following_count: int
    new_followers_24h: int
    public_project_count: int


def find_visible_user_query(username: str) -> Select:
    # lower() on both sides, like sign-up (auth.py): usernames are unique
    # case-insensitively, so /users/Maya and /users/maya are the same person.
    return select(User).where(func.lower(User.username) == func.lower(username), _VISIBLE)


def followers_query(user_id: uuid.UUID) -> Select:
    """Who follows user_id: rows of (User, followed_at), newest first."""
    return (
        select(User, UserFollow.created_at.label("followed_at"))
        .join(UserFollow, UserFollow.follower_id == User.id)
        .where(UserFollow.followed_id == user_id, _VISIBLE)
        .order_by(UserFollow.created_at.desc(), User.username)
    )


def following_query(user_id: uuid.UUID) -> Select:
    """Who user_id follows: rows of (User, followed_at), newest first."""
    return (
        select(User, UserFollow.created_at.label("followed_at"))
        .join(UserFollow, UserFollow.followed_id == User.id)
        .where(UserFollow.follower_id == user_id, _VISIBLE)
        .order_by(UserFollow.created_at.desc(), User.username)
    )


def public_projects_query(user_id: uuid.UUID) -> Select:
    return (
        select(Project)
        .where(Project.owner_id == user_id, Project.is_public == true(), Project.is_deleted == false())
        .order_by(Project.created_at.desc())
    )


def _count(listing: Select):
    return select(func.count()).select_from(listing.order_by(None).subquery()).scalar_subquery()


def profile_counts_query(user_id: uuid.UUID, now: datetime) -> Select:
    recent_followers = followers_query(user_id).where(UserFollow.created_at >= now - NEW_FOLLOWER_WINDOW)
    return select(
        _count(followers_query(user_id)).label("follower_count"),
        _count(following_query(user_id)).label("following_count"),
        _count(recent_followers).label("new_followers_24h"),
        _count(public_projects_query(user_id)).label("public_project_count"),
    )


def follow_statement(follower_id: uuid.UUID, followed_id: uuid.UUID):
    # The primary key (follower_id, followed_id) makes the database the only
    # judge of "already following": a second follow, even a concurrent one,
    # inserts nothing instead of failing.
    return (
        insert(UserFollow)
        .values(follower_id=follower_id, followed_id=followed_id)
        .on_conflict_do_nothing(index_elements=["follower_id", "followed_id"])
    )


def unfollow_statement(follower_id: uuid.UUID, followed_id: uuid.UUID):
    return delete(UserFollow).where(UserFollow.follower_id == follower_id, UserFollow.followed_id == followed_id)


async def find_visible_user(db: AsyncSession, username: str) -> User | None:
    return (await db.execute(find_visible_user_query(username))).scalars().first()


async def load_profile_counts(db: AsyncSession, user_id: uuid.UUID, now: datetime) -> ProfileCounts:
    row = (await db.execute(profile_counts_query(user_id, now))).one()
    return ProfileCounts(**{name: int(value) for name, value in row._mapping.items()})


async def is_following(db: AsyncSession, follower_id: uuid.UUID, followed_id: uuid.UUID) -> bool:
    query = select(
        exists().where(UserFollow.follower_id == follower_id, UserFollow.followed_id == followed_id)
    )
    return bool((await db.execute(query)).scalar())


async def load_page(db: AsyncSession, query: Select, limit: int, offset: int) -> list:
    return list((await db.execute(query.limit(limit).offset(offset))).all())
