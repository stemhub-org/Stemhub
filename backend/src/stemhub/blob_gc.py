"""Garbage collection for content-addressed blobs.

Blobs with ``ref_count == 0`` and older than the grace window get their
storage bytes deleted and their DB row removed. The grace window prevents
races between blob upload (idempotent, by SHA-256) and the subsequent
version-create call that would increment ref_count.

This module exports a callable. It is NOT a scheduler — wire it into a
cron job, a background worker, or a manual admin endpoint depending on
deployment target.

See docs/content-addressed-storage.md.
"""
from __future__ import annotations

import logging
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from .blob_usage import count_live_uses
from .models import Blob
from .storage import StorageService

logger = logging.getLogger(__name__)

DEFAULT_GRACE_HOURS = 24


@dataclass(frozen=True)
class GcResult:
    scanned: int
    deleted: int
    failed: int
    # Blobs still used although their count said 0: kept, with the count corrected.
    repaired: int = 0


async def sweep_orphan_blobs(
    *,
    db: AsyncSession,
    storage: StorageService,
    grace_hours: int = DEFAULT_GRACE_HOURS,
    batch_size: int = 500,
) -> GcResult:
    """Delete blobs with ref_count == 0 older than the grace window.

    First, per project, the unused blobs are marked as being erased; then each
    file is erased, and its row with it, in a transaction of its own. From the
    mark on, a save sees the blob as missing and uploads it again, so a crash or
    a storage failure halfway leaves a row the next sweep retries, never a
    version whose file is gone nor a file nobody tracks.

    The count alone is never trusted to erase a file: the versions' manifests
    are checked too.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(hours=grace_hours)
    rows = (
        await db.execute(
            select(Blob.project_id, Blob.sha256)
            .where(Blob.ref_count == 0, Blob.created_at < cutoff)
            .limit(batch_size)
        )
    ).all()
    candidates: dict[UUID, set[str]] = defaultdict(set)
    for project_id, sha256 in rows:
        candidates[project_id].add(sha256)

    deleted = failed = repaired = 0
    for project_id, shas in candidates.items():
        unused, corrected = await _mark_unused(db, project_id=project_id, shas=shas, cutoff=cutoff)
        repaired += corrected
        for sha256 in unused:
            erased = await _erase(db, storage, project_id=project_id, sha256=sha256)
            deleted += erased is True
            failed += erased is False

    return GcResult(scanned=len(rows), deleted=deleted, failed=failed, repaired=repaired)


async def _mark_unused(
    db: AsyncSession, *, project_id: UUID, shas: set[str], cutoff: datetime
) -> tuple[list[str], int]:
    """Mark the blobs no live version uses as being erased, and correct the
    count of the others. Returns the marked hashes and how many were corrected."""
    result = await db.execute(
        select(Blob)
        .where(
            Blob.project_id == project_id,
            Blob.sha256.in_(shas),
            Blob.ref_count == 0,
            # Again: one listed above may have been uploaded again since.
            Blob.created_at < cutoff,
        )
        .order_by(Blob.sha256)
        # A blob a save is using right now is left for the next sweep.
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    blobs = result.scalars().all()
    # Read once the rows are locked: no version can start using them any more.
    uses = await count_live_uses(db, project_id=project_id) if blobs else {}

    marked: list[str] = []
    for blob in blobs:
        if blob.sha256 in uses:
            logger.error(
                "gc: blob %s/%s has ref_count 0 but %d live versions use it; kept",
                project_id, blob.sha256, uses[blob.sha256],
            )
            blob.ref_count = uses[blob.sha256]
        else:
            blob.erasing_since = blob.erasing_since or datetime.now(timezone.utc)
            marked.append(blob.sha256)
    corrected = len(blobs) - len(marked)
    await db.commit()
    return marked, corrected


async def _erase(db: AsyncSession, storage: StorageService, *, project_id: UUID, sha256: str) -> bool | None:
    """Erase a marked blob's file, then its row. None if it was uploaded again
    since it was marked, or is being uploaded right now."""
    result = await db.execute(
        select(Blob)
        .where(Blob.project_id == project_id, Blob.sha256 == sha256, Blob.erasing_since.is_not(None))
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    blob = result.scalar_one_or_none()
    if blob is None:
        await db.rollback()
        return None

    try:
        storage.delete_blob(blob.storage_uri)
    except Exception:
        # Any storage failure (bucket credentials, network, disk): the row stays marked for the next sweep.
        logger.exception("gc: failed to delete blob %s/%s from storage", project_id, sha256)
        await db.rollback()
        return False

    await db.delete(blob)
    await db.commit()
    return True
