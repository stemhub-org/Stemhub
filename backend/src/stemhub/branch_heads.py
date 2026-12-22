"""Where a branch stands: its latest version, or the one it started from.

Branch carries no head pointer; the latest version is defined by created_at, the
same rule the version history uses. Lock the branch before relying on its head
to write to it: saving and accepting both do.
"""
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from stemhub.models import Branch, Version


async def latest_version(db: AsyncSession, branch_id: UUID) -> Version | None:
    """The latest live version saved on the branch itself."""
    result = await db.execute(
        select(Version)
        .where(Version.branch_id == branch_id, Version.is_deleted == False)
        .order_by(Version.created_at.desc(), Version.id.desc())
        .limit(1)
    )
    return result.scalars().first()


async def branch_head(db: AsyncSession, branch: Branch) -> Version | None:
    """What someone opening the branch gets: its latest live version, else the
    version it was created from, else nothing."""
    latest = await latest_version(db, branch.id)
    if latest is not None or branch.start_version_id is None:
        return latest
    result = await db.execute(
        select(Version).where(Version.id == branch.start_version_id, Version.is_deleted == False)
    )
    return result.scalars().first()


async def branch_head_id(db: AsyncSession, branch: Branch) -> UUID | None:
    head = await branch_head(db, branch)
    return head.id if head else None
