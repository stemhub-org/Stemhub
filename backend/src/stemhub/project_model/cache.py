"""Project-scoped persistent extraction cache; blocking work runs in a worker."""

from __future__ import annotations

import asyncio
import hashlib
import logging
from typing import NamedTuple
from uuid import UUID

from anyio import CapacityLimiter, to_thread
from sqlalchemy import String, func, literal, select
from sqlalchemy.dialects.postgresql import JSONB, insert
from sqlalchemy.ext.asyncio import AsyncSession

from stemhub.daws import ProjectReader, ProjectReadError, readable_daws, reader_for
from stemhub.database import AsyncSessionLocal
from stemhub.manifests import blob_refs
from stemhub.models import Blob, CachedProjectModel, Version
from stemhub.storage import StorageChecksumError, StorageService, get_storage_service

logger = logging.getLogger(__name__)


class _Key(NamedTuple):
    """What the cache knows a file by."""

    project_id: UUID
    sha256: str
    reader_version: str


_prefetch_tasks: dict[_Key, asyncio.Task] = {}
MAX_PREFETCH_TASKS = 16
_extraction_slots = CapacityLimiter(2)


def _extract(reader: ProjectReader, storage: StorageService, uri: str, sha256: str) -> dict:
    with storage.fetch_blob(uri) as path:
        with path.open("rb") as source:
            checksum = hashlib.sha256()
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                checksum.update(chunk)
            actual = checksum.hexdigest()
        if actual != sha256:
            # Damaged on the way or in the store, which can be repaired: not the project's fault.
            raise StorageChecksumError(expected=sha256, actual=actual)
        return reader.read(path).model_dump(mode="json")


async def _cached(
    db: AsyncSession, *, key: _Key, sections: tuple[str, ...]
) -> tuple[str | None, dict | None] | None:
    """The error or the model kept for a file, or None if it was never read."""
    document = CachedProjectModel.model_json
    if sections:
        # Picked by PostgreSQL: a project's notes can weigh megabytes.
        parts = (part for name in sections for part in (literal(name, String), document[name]))
        document = func.jsonb_build_object(*parts, type_=JSONB)
    result = await db.execute(
        select(CachedProjectModel.error, document).where(
            CachedProjectModel.project_id == key.project_id,
            CachedProjectModel.project_file_sha256 == key.sha256,
            CachedProjectModel.extractor_version == key.reader_version,
        )
    )
    row = result.first()
    return tuple(row) if row else None


async def get_project_model(
    *,
    reader: ProjectReader,
    project_id: UUID,
    sha256: str,
    db: AsyncSession,
    storage: StorageService,
    sections: tuple[str, ...] = (),
) -> dict:
    """The project model of a stored file, as JSON: at least the ``sections`` asked for, or all of it.

    Commits ``db``. Raises ProjectReadError if the file will never be readable,
    which is remembered; any other failure may not last, and isn't.
    """
    cached = await _cached(db, key=_Key(project_id, sha256, reader.version), sections=sections)
    if cached is not None:
        error, document = cached
        if error:
            raise ProjectReadError(error)
        return document
    result = await db.execute(select(Blob.storage_uri).where(Blob.project_id == project_id, Blob.sha256 == sha256))
    storage_uri = result.scalars().first()
    # Gives the connection back: reading can take long, and so can waiting for a turn.
    await db.commit()
    if storage_uri is None:
        raise ProjectReadError("The project file of this version is missing from storage.")
    error = None
    document = None
    try:
        document = await to_thread.run_sync(_extract, reader, storage, storage_uri, sha256, limiter=_extraction_slots)
    except ProjectReadError as exc:
        error = str(exc)
    values = dict(
        project_id=project_id,
        project_file_sha256=sha256,
        extractor_version=reader.version,
        model_json=document,
        error=error,
    )
    await db.execute(insert(CachedProjectModel).values(**values).on_conflict_do_nothing())
    await db.commit()
    if error:
        raise ProjectReadError(error)
    return document


async def model_for_version(
    *,
    version: Version,
    project_id: UUID,
    db: AsyncSession,
    storage: StorageService,
    sections: tuple[str, ...] = (),
) -> dict:
    reader = reader_for(version)
    if reader is None:
        raise ProjectReadError(f"Only {readable_daws()} projects can be read for now.")
    project_file, _ = blob_refs(version.manifest_json)
    if project_file is None:
        raise ProjectReadError("This version has no project file to read.")
    return await get_project_model(
        reader=reader, project_id=project_id, sha256=project_file.sha256, db=db, storage=storage, sections=sections
    )


async def _prefetch(reader: ProjectReader, project_id: UUID, sha256: str) -> None:
    try:
        async with AsyncSessionLocal() as db:
            await get_project_model(
                reader=reader, project_id=project_id, sha256=sha256, db=db, storage=get_storage_service()
            )
    except Exception as exc:
        # Not its message, which can hold a path. The next read tries again.
        logger.warning("Project model prefetch failed for project %s: %s", project_id, type(exc).__name__)


def prefetch_after_save(project_id: UUID, version: Version) -> None:
    """Schedule after commit with a separate session; never await parsing."""
    if len(_prefetch_tasks) >= MAX_PREFETCH_TASKS:
        return
    project_file, _ = blob_refs(version.manifest_json)
    reader = reader_for(version)
    if project_file is None or reader is None:
        return
    key = _Key(project_id, project_file.sha256, reader.version)
    if key in _prefetch_tasks:
        return
    task = asyncio.create_task(_prefetch(reader, project_id, project_file.sha256))
    _prefetch_tasks[key] = task
    task.add_done_callback(lambda _: _prefetch_tasks.pop(key, None))
