"""Views of public projects, the "most viewed" signal of the explore page.

    await record_project_view(db, project=project, viewer=current_user)

counts a view when someone opens a public project they don't work on. A
viewer counts once per project and per day (UTC): reloading the page or
switching branches doesn't add views, and nobody can push their own
projects up by opening them.
"""
import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from .models import Collaborator, Project, ProjectView, User

logger = logging.getLogger(__name__)


async def is_project_member(db: AsyncSession, *, project: Project, user: User) -> bool:
    if project.owner_id == user.id:
        return True
    result = await db.execute(
        select(Collaborator.user_id).where(
            Collaborator.project_id == project.id,
            Collaborator.user_id == user.id,
        )
    )
    return result.first() is not None


async def record_project_view(
    db: AsyncSession, *, project: Project, viewer: User, now: datetime | None = None
) -> bool:
    """Record the view and commit it. Returns whether it was a countable view
    (public project, viewer not a member), already counted today or not.

    Never raises: a view that can't be stored must not stop anyone from
    opening the project.
    """
    if not project.is_public or project.is_deleted:
        return False
    project_id = project.id
    now = now or datetime.now(timezone.utc)
    try:
        if await is_project_member(db, project=project, user=viewer):
            return False
        await db.execute(
            insert(ProjectView)
            .values(project_id=project_id, viewer_id=viewer.id, viewed_on=now.date(), viewed_at=now)
            .on_conflict_do_nothing(constraint="uq_project_view_project_viewer_day")
        )
        await db.commit()
    except SQLAlchemyError:
        logger.exception("Could not record a view of project %s", project_id)
        await db.rollback()
    return True
