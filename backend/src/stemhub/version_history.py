"""A branch's versions, newest first, whole or page by page.

Pages are asked by the last version already received, not by a page number: a
save made meanwhile never shifts them, so no version is shown twice or missed.
"""
from __future__ import annotations

from collections.abc import Sequence
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from stemhub.models import Version

MAX_PAGE_SIZE = 100


async def newest_versions(
    db: AsyncSession,
    branch_id: UUID,
    *,
    limit: int | None = None,
    before: UUID | None = None,
    options: Sequence = (),
) -> list[Version]:
    """The branch's live versions, those older than ``before`` if given."""
    query = (
        select(Version)
        .options(*options)
        .where(Version.branch_id == branch_id, Version.is_deleted == False)
        .order_by(Version.created_at.desc(), Version.id.desc())
        .limit(limit)
    )
    if before is not None:
        # Found even once deleted: deleting a version doesn't break the next page.
        cursor = await db.execute(
            select(Version.created_at, Version.id).where(Version.id == before, Version.branch_id == branch_id)
        )
        position = cursor.first()
        if position is None:
            raise HTTPException(status_code=404, detail="Version not found on this branch")
        query = query.where(tuple_(Version.created_at, Version.id) < tuple_(*position))
    return list((await db.execute(query)).scalars().all())


async def compared_versions(
    db: AsyncSession, branch_id: UUID, page: Sequence[Version], older: Version | None
) -> dict[UUID, Version]:
    """What each version of a page is compared to: the version it was saved from
    if it is on the branch, else the one before it.

    ``older`` is the version right after the page; None at the end of the history.
    """
    known = {version.id: version for version in (*page, *([older] if older else []))}
    wanted = {version.parent_version_id for version in page if version.parent_version_id} - known.keys()
    if wanted:
        parents = await db.execute(
            select(Version).where(
                Version.id.in_(wanted), Version.branch_id == branch_id, Version.is_deleted == False
            )
        )
        known = {**known, **{parent.id: parent for parent in parents.scalars()}}
    previous = dict(zip((version.id for version in page), (*page[1:], older)))
    compared = {version.id: known.get(version.parent_version_id) or previous[version.id] for version in page}
    return {version_id: base for version_id, base in compared.items() if base is not None}
