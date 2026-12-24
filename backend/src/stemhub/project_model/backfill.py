"""Reading the project files of versions saved before their DAW had a reader (or a newer one)."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from stemhub.daws import reader_for
from stemhub.manifests import blob_refs
from stemhub.models import Branch, Project, Version
from stemhub.storage import StorageService

from .cache import get_project_model

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class BackfillResult:
    scanned: int
    ready: int
    failed: int
    skipped: int
    # Where the next batch starts; None once every version was seen.
    next_after_version_id: UUID | None


async def backfill_project_models(
    *,
    db: AsyncSession,
    storage: StorageService,
    limit: int,
    after_version_id: UUID | None = None,
    project_id: UUID | None = None,
) -> BackfillResult:
    """One batch of live versions, by id. A file that can't be read doesn't stop it."""
    query = (
        select(Version, Branch.project_id)
        .join(Branch, Version.branch_id == Branch.id)
        .join(Project, Branch.project_id == Project.id)
        .where(Version.is_deleted == False, Branch.is_deleted == False, Project.is_deleted == False)
        .order_by(Version.id)
        .limit(limit + 1)
    )
    if after_version_id is not None:
        query = query.where(Version.id > after_version_id)
    if project_id is not None:
        query = query.where(Branch.project_id == project_id)
    rows = (await db.execute(query)).all()
    batch = rows[:limit]
    # Read now: the rollback after a failure expires the versions.
    next_after_version_id = batch[-1][0].id if len(rows) > limit else None
    files = {}
    for version, owner_project_id in batch:
        project_file, _ = blob_refs(version.manifest_json)
        reader = reader_for(version)
        if project_file is not None and reader is not None:
            files[owner_project_id, project_file.sha256] = reader

    ready = 0
    for (owner_project_id, sha256), reader in files.items():
        try:
            await get_project_model(
                reader=reader, project_id=owner_project_id, sha256=sha256, db=db, storage=storage
            )
            ready += 1
        except Exception as exc:
            await db.rollback()
            # Not its message, which can hold a path.
            logger.warning("No project model for %s in project %s: %s", sha256, owner_project_id, type(exc).__name__)
    return BackfillResult(
        scanned=len(batch),
        ready=ready,
        failed=len(files) - ready,
        skipped=len(batch) - len(files),
        next_after_version_id=next_after_version_id,
    )
