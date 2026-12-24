"""Copy the stored files from a former provider to the new one.

    python -m stemhub.storage.migrate --from gcs --to s3

First set STEMHUB_STORAGE_PROVIDER to the new provider, and keep the former
one's settings: the site keeps working meanwhile, new files go to the new store
and the others are read where they are. Can be stopped and run again.

Nothing is deleted from the former store, so nothing can be lost and going back
stays possible. Empty it once this reports no file left: until then, it also
keeps the files of accounts erased after their copy.
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import sys
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from typing import TypeVar
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.future import select

from stemhub.database import AsyncSessionLocal
from stemhub.models import Blob, Project

from .config import get_storage_service, open_store
from .errors import StorageConfigurationError
from .object_store import ObjectStore
from .service import Location, StorageService, preview_prefix

logger = logging.getLogger(__name__)

Sessions = async_sessionmaker[AsyncSession]
Item = TypeVar("Item")


@dataclass(frozen=True)
class MigrationResult:
    copied: int
    failed: int
    # Files the database still says are in the former store.
    remaining: int


async def migrate(sessions: Sessions, storage: StorageService, former: ObjectStore) -> MigrationResult:
    """Copy the previews, then the blobs, to the primary store.

    One transaction per file, its row locked, so that neither the cleanup, an
    upload nor an account's erasure touches it meanwhile."""
    if former.name == storage.primary.name:
        raise StorageConfigurationError(f"The files are already in {former.name!r}")

    # Previews first: unlike blobs, they are only looked for in the primary store.
    async with sessions() as db:
        project_ids = (await db.execute(select(Project.id))).scalars().all()
    previews = await _copy_each(
        sessions, project_ids, lambda db, project_id: _copy_preview(db, storage, former, project_id)
    )
    blobs = await _copy_each(
        sessions, await _blobs_in(sessions, former), lambda db, blob: _copy_blob(db, storage, former, *blob)
    )
    return MigrationResult(
        copied=previews[0] + blobs[0],
        failed=previews[1] + blobs[1],
        remaining=len(await _blobs_in(sessions, former)),
    )


async def _blobs_in(sessions: Sessions, store: ObjectStore) -> list[tuple[UUID, str]]:
    async with sessions() as db:
        rows = (await db.execute(select(Blob.project_id, Blob.sha256, Blob.storage_uri))).all()
    return [(row.project_id, row.sha256) for row in rows if Location.parse(row.storage_uri).store == store.name]


async def _copy_each(
    sessions: Sessions, items: Iterable[Item], copy: Callable[[AsyncSession, Item], Awaitable[bool]]
) -> tuple[int, int]:
    copied = failed = 0
    for item in items:
        try:
            async with sessions() as db:
                copied += await copy(db, item)
        except Exception:
            # Any failure concerns this file only: the next run retries it.
            logger.exception("Could not copy %s", item)
            failed += 1
    return copied, failed


async def _copy_blob(
    db: AsyncSession, storage: StorageService, former: ObjectStore, project_id: UUID, sha256: str
) -> bool:
    result = await db.execute(
        select(Blob)
        .where(Blob.project_id == project_id, Blob.sha256 == sha256, Blob.erasing_since.is_(None))
        .with_for_update()
    )
    blob = result.scalar_one_or_none()
    if blob is None or Location.parse(blob.storage_uri).store != former.name:
        return False  # erased, being erased, or copied since it was listed

    with former.fetch(Location.parse(blob.storage_uri).key) as path, path.open("rb") as source:
        # Refuses a copy whose bytes changed.
        stored = storage.store_blob(project_id=project_id, source=source, expected_sha256=sha256)
    blob.storage_uri = stored.path
    await db.commit()
    return True


async def _copy_preview(
    db: AsyncSession, storage: StorageService, former: ObjectStore, project_id: UUID
) -> bool:
    locked = await db.execute(select(Project.id).where(Project.id == project_id).with_for_update(key_share=True))
    if locked.scalar_one_or_none() is None or storage.has_project_preview(project_id):
        return False  # erased, or already copied or replaced
    key = next(iter(former.list(preview_prefix(project_id))), None)
    if key is None:
        return False
    with former.fetch(key) as path, path.open("rb") as source:
        storage.store_project_preview(project_id=project_id, filename=key, source=source)
    return True


async def _main(former_name: str, new_name: str) -> int:
    storage = get_storage_service()
    if storage.primary.name != new_name:
        # Otherwise a forgotten setting would copy everything to the wrong place.
        print(f"STEMHUB_STORAGE_PROVIDER is {storage.primary.name!r}, not {new_name!r}: nothing copied", file=sys.stderr)
        return 2
    result = await migrate(AsyncSessionLocal, storage, open_store(former_name))
    print(f"{result.copied} files copied, {result.failed} failed, {result.remaining} still only in {former_name!r}")
    return 1 if result.failed or result.remaining else 0


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="Copy the stored files from a former provider to the new one.")
    parser.add_argument("--from", dest="former", required=True, help="the former provider, such as gcs")
    parser.add_argument("--to", dest="new", required=True, help="the new one, as in STEMHUB_STORAGE_PROVIDER")
    arguments = parser.parse_args()
    sys.exit(asyncio.run(_main(arguments.former, arguments.new)))
