"""Which versions use a blob, and the row locks that keep the answer true.

``Blob.ref_count`` is the number of live versions listing the blob. Whoever
changes it, or erases the blob because it is 0, first locks the row: two saves
at once then count as two, and the cleanup never erases a file a save is about
to use. ``Blob.erasing_since`` marks a blob whose file is being erased: to
everyone but the cleanup it is missing, until it is uploaded again.
"""
from __future__ import annotations

from collections.abc import Collection
from uuid import UUID

from sqlalchemy import Text, cast, distinct, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from .models import Blob, Branch, Version

_SHA256_PATTERN = "[0-9a-f]{64}"


async def lock_blobs(db: AsyncSession, *, project_id: UUID, shas: Collection[str]) -> list[Blob]:
    """The project's usable blobs with these hashes, locked until the
    transaction ends. The ones not returned are missing.

    Always locked in the same order, so two saves sharing files wait for each
    other instead of deadlocking.
    """
    result = await db.execute(
        select(Blob)
        .where(Blob.project_id == project_id, Blob.sha256.in_(shas), Blob.erasing_since.is_(None))
        .order_by(Blob.sha256)
        .with_for_update()
        # The count as it is once the lock is held, not as this session last saw it.
        .execution_options(populate_existing=True)
    )
    return list(result.scalars().all())


async def count_live_uses(db: AsyncSession, *, project_id: UUID) -> dict[str, int]:
    """For each hash the project's live versions list, how many of them do.

    Reads every manifest of the project once, and looks for hashes anywhere in
    the stored JSON, whatever the manifest version: one this code can't read
    yet still protects its files.
    """
    hashes = (
        select(
            Version.id.label("version_id"),
            func.array_to_string(
                func.regexp_matches(cast(Version.manifest_json, Text), _SHA256_PATTERN, "g"), ""
            ).label("sha256"),
        )
        .join(Branch, Version.branch_id == Branch.id)
        .where(Branch.project_id == project_id, Version.is_deleted == False)
        .subquery()
    )
    result = await db.execute(
        select(hashes.c.sha256, func.count(distinct(hashes.c.version_id))).group_by(hashes.c.sha256)
    )
    return {sha256: uses for sha256, uses in result.all()}
