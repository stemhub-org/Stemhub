"""Tests for stemhub.project_views (issue #332): which openings of a project
count as a view, and that a view is stored once per viewer, project and day."""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock

from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import OperationalError

from stemhub.models import Project, User
from stemhub.project_views import record_project_view

NOW = datetime(2026, 11, 30, 21, 15, tzinfo=timezone.utc)


def _user() -> User:
    return User(id=uuid.uuid4(), username=f"u{uuid.uuid4().hex[:6]}", email="x@example.com", password_hash="x")


def _project(owner: User, *, is_public: bool = True, is_deleted: bool = False) -> Project:
    return Project(id=uuid.uuid4(), owner_id=owner.id, name="Demo", is_public=is_public, is_deleted=is_deleted)


def _db(*, is_collaborator: bool = False, insert_error: Exception | None = None) -> MagicMock:
    """A session whose first query is the collaborator lookup."""
    db = MagicMock()
    collaborator = MagicMock()
    collaborator.first.return_value = (uuid.uuid4(),) if is_collaborator else None
    db.execute = AsyncMock(side_effect=[collaborator, insert_error or MagicMock()])
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    return db


def _sql(statement) -> str:
    return str(statement.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}))


def _record(db, project, viewer) -> bool:
    return asyncio.run(record_project_view(db, project=project, viewer=viewer, now=NOW))


def test_a_visitor_opening_a_public_project_is_recorded_once_per_day():
    owner, visitor = _user(), _user()
    project = _project(owner)
    db = _db()

    assert _record(db, project, visitor) is True

    insert = _sql(db.execute.await_args_list[1].args[0])
    assert insert.startswith("INSERT INTO project_view")
    assert str(project.id) in insert and str(visitor.id) in insert
    assert "'2026-11-30'" in insert
    assert "ON CONFLICT ON CONSTRAINT uq_project_view_project_viewer_day DO NOTHING" in insert
    db.commit.assert_awaited_once()


def test_the_owner_opening_their_project_is_not_a_view():
    owner = _user()
    db = _db()

    assert _record(db, _project(owner), owner) is False

    db.execute.assert_not_awaited()
    db.commit.assert_not_awaited()


def test_a_collaborator_opening_the_project_is_not_a_view():
    db = _db(is_collaborator=True)

    assert _record(db, _project(_user()), _user()) is False

    assert db.execute.await_count == 1
    db.commit.assert_not_awaited()


def test_private_and_deleted_projects_are_never_counted():
    for project in (_project(_user(), is_public=False), _project(_user(), is_deleted=True)):
        db = _db()
        assert _record(db, project, _user()) is False
        db.execute.assert_not_awaited()


def test_a_view_that_cannot_be_stored_does_not_stop_the_page():
    db = _db(insert_error=OperationalError("INSERT", {}, Exception("database is gone")))

    assert _record(db, _project(_user()), _user()) is True

    db.rollback.assert_awaited_once()
    db.commit.assert_not_awaited()
