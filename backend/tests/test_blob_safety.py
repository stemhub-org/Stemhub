"""A file still used by a version is never erased, whatever runs at the same time.

These run on a real PostgreSQL (see pg_helpers.py): they are about row locks and
concurrent transactions.
"""
import asyncio
import hashlib
import io
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, UploadFile
from sqlalchemy import select
from starlette.datastructures import Headers

from pg_helpers import backend_pid, database, requires_postgres, wait_until_locked
from stemhub import blob_gc
from stemhub.blob_gc import sweep_orphan_blobs
from stemhub.models import Blob, Branch, Project, User, Version
from stemhub.routers.blobs import CheckMissingRequest, check_missing, upload_blob
from stemhub.routers.versions import create_version_from_manifest, delete_version
from stemhub.schemas import VersionFromManifestCreate
from stemhub.storage import LocalFilesystemStorageService

pytestmark = requires_postgres

PROJECT_BYTES, KICK_BYTES = b"project file", b"kick"
TWO_DAYS_AGO = timedelta(days=2)


def _sha(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def _manifest() -> dict:
    return {
        "manifest_version": 2,
        "source_daw": "FL Studio",
        "source_project_filename": "Song.flp",
        "project_file": {"sha256": _sha(PROJECT_BYTES), "size_bytes": len(PROJECT_BYTES), "path": "Song.flp"},
        "assets": [{"sha256": _sha(KICK_BYTES), "size_bytes": len(KICK_BYTES), "path": "Samples/kick.wav"}],
    }


async def _seed(sessions, storage, *, versions: int = 0, ref_count: int | None = None, age: timedelta = TWO_DAYS_AGO):
    """A project whose two files are stored, used by ``versions`` versions.
    ``ref_count`` overrides the count those versions should give."""
    async with sessions() as db:
        owner = User(email="owner@example.com", username="owner", password_hash="unused")
        db.add(owner)
        await db.flush()
        project = Project(owner_id=owner.id, name="Night Drive")
        db.add(project)
        await db.flush()
        branch = Branch(project_id=project.id, name="main")
        db.add(branch)
        await db.flush()
        rows = [
            Version(branch_id=branch.id, created_by=owner.id, manifest_json=_manifest(), manifest_version=2)
            for _ in range(versions)
        ]
        db.add_all(rows)
        for content in (PROJECT_BYTES, KICK_BYTES):
            stored = storage.store_blob(project_id=project.id, source=io.BytesIO(content))
            db.add(Blob(
                project_id=project.id, sha256=stored.checksum_sha256, size_bytes=stored.size_bytes,
                storage_uri=stored.path, ref_count=versions if ref_count is None else ref_count,
                created_at=datetime.now(timezone.utc) - age,
            ))
        await db.commit()
        return SimpleNamespace(owner=owner, project_id=project.id, branch_id=branch.id, version_ids=[row.id for row in rows])


async def _ref_counts(sessions) -> list[int]:
    async with sessions() as db:
        return list((await db.execute(select(Blob.ref_count))).scalars().all())


async def _stored_files(sessions, storage) -> set[bytes]:
    async with sessions() as db:
        uris = (await db.execute(select(Blob.storage_uri))).scalars().all()
    return {storage.resolve_blob_path(uri).read_bytes() for uri in uris}


def _hold_commit(db):
    """Make the session stop right before its commit, with its changes sent and its locks held."""
    reached, release = asyncio.Event(), asyncio.Event()
    commit = db.commit

    async def gated_commit():
        await db.flush()
        reached.set()
        await release.wait()
        await commit()

    db.commit = gated_commit
    return reached, release


def _save(seed, db, parent_id=None):
    payload = VersionFromManifestCreate(manifest=_manifest(), parent_version_id=parent_id)
    return create_version_from_manifest(seed.branch_id, payload, current_user=seed.owner, db=db)


def test_two_versions_saved_at_once_are_both_counted(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (engine, sessions):
            seed = await _seed(sessions, storage)
            async with sessions() as first, sessions() as second:
                reached, release = _hold_commit(first)
                second_pid = await backend_pid(second)
                first_save = asyncio.create_task(_save(seed, first))
                await asyncio.wait_for(reached.wait(), timeout=5)
                second_save = asyncio.create_task(_save(seed, second))
                await wait_until_locked(engine, second_pid)
                release.set()
                await asyncio.wait_for(asyncio.gather(first_save, second_save), timeout=5)
            assert await _ref_counts(sessions) == [2, 2]
    asyncio.run(scenario())


def test_a_version_deleted_twice_at_once_is_only_discounted_once(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (engine, sessions):
            seed = await _seed(sessions, storage, versions=2)
            async with sessions() as first, sessions() as second:
                reached, release = _hold_commit(first)
                second_pid = await backend_pid(second)

                async def delete(db):
                    return await delete_version(seed.version_ids[0], current_user=seed.owner, db=db)

                first_delete = asyncio.create_task(delete(first))
                await asyncio.wait_for(reached.wait(), timeout=5)
                second_delete = asyncio.create_task(delete(second))
                await wait_until_locked(engine, second_pid)
                release.set()
                await asyncio.wait_for(first_delete, timeout=5)
                with pytest.raises(HTTPException) as refused:
                    await asyncio.wait_for(second_delete, timeout=5)
                assert refused.value.status_code == 404
            assert await _ref_counts(sessions) == [1, 1]
    asyncio.run(scenario())


def test_cleanup_erases_unused_files_and_their_rows(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (_, sessions):
            await _seed(sessions, storage)
            async with sessions() as db:
                result = await sweep_orphan_blobs(db=db, storage=storage)
            assert (result.scanned, result.deleted, result.failed, result.repaired) == (2, 2, 0, 0)
            assert await _ref_counts(sessions) == []
            assert [path for path in tmp_path.rglob("*") if path.is_file()] == []
    asyncio.run(scenario())


def test_cleanup_ignores_files_in_use(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (_, sessions):
            await _seed(sessions, storage, versions=1)
            async with sessions() as db:
                assert (await sweep_orphan_blobs(db=db, storage=storage)).scanned == 0
            assert await _stored_files(sessions, storage) == {PROJECT_BYTES, KICK_BYTES}
    asyncio.run(scenario())


def test_cleanup_keeps_recent_files_a_save_may_be_about_to_use(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (_, sessions):
            await _seed(sessions, storage, age=timedelta(hours=1))
            async with sessions() as db:
                assert (await sweep_orphan_blobs(db=db, storage=storage)).scanned == 0
            assert await _stored_files(sessions, storage) == {PROJECT_BYTES, KICK_BYTES}
    asyncio.run(scenario())


def test_cleanup_keeps_used_files_whose_count_is_wrong_and_repairs_it(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (_, sessions):
            await _seed(sessions, storage, versions=2, ref_count=0)
            async with sessions() as db:
                result = await sweep_orphan_blobs(db=db, storage=storage)
            assert (result.deleted, result.repaired) == (0, 2)
            assert await _ref_counts(sessions) == [2, 2]
            assert await _stored_files(sessions, storage) == {PROJECT_BYTES, KICK_BYTES}
    asyncio.run(scenario())


def test_cleanup_leaves_the_files_of_a_save_in_progress(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (_, sessions):
            seed = await _seed(sessions, storage)
            async with sessions() as saving, sessions() as cleaning:
                reached, release = _hold_commit(saving)
                save = asyncio.create_task(_save(seed, saving))
                try:
                    await asyncio.wait_for(reached.wait(), timeout=5)
                    result = await asyncio.wait_for(sweep_orphan_blobs(db=cleaning, storage=storage), timeout=5)
                finally:
                    release.set()
                    await save
            assert result.deleted == 0
            assert await _ref_counts(sessions) == [1, 1]
            assert await _stored_files(sessions, storage) == {PROJECT_BYTES, KICK_BYTES}
    asyncio.run(scenario())


class _FailsOnce(LocalFilesystemStorageService):
    """The first deletion fails with an error the storage layer didn't wrap,
    after erasing the file when ``erases`` is set (a timeout on the answer)."""

    def __init__(self, root, *, erases: bool):
        super().__init__(root)
        self.erases, self.failed = erases, False

    def delete_blob(self, storage_uri):
        if self.failed:
            return super().delete_blob(storage_uri)
        self.failed = True
        if self.erases:
            super().delete_blob(storage_uri)
        raise OSError("connection reset")


def _upload(seed, db, storage, content: bytes):
    file = UploadFile(io.BytesIO(content), headers=Headers({"content-type": "audio/wav"}))
    return upload_blob(seed.project_id, _sha(content), file=file, current_user=seed.owner, db=db, storage=storage)


def _missing(seed, db):
    payload = CheckMissingRequest(sha256s=[_sha(PROJECT_BYTES), _sha(KICK_BYTES)])
    return check_missing(seed.project_id, payload, current_user=seed.owner, db=db)


def test_a_file_that_cannot_be_erased_does_not_stop_the_cleanup(tmp_path):
    async def scenario():
        storage = _FailsOnce(tmp_path, erases=False)
        async with database() as (_, sessions):
            await _seed(sessions, storage)
            async with sessions() as db:
                result = await sweep_orphan_blobs(db=db, storage=storage)
            assert (result.deleted, result.failed) == (1, 1)
            assert await _ref_counts(sessions) == [0]
            async with sessions() as db:
                assert (await sweep_orphan_blobs(db=db, storage=storage)).deleted == 1
            assert await _ref_counts(sessions) == []
    asyncio.run(scenario())


def test_a_file_whose_erasure_was_cut_short_is_uploaded_again_before_being_used(tmp_path):
    """The bytes may be gone while the row is still there: no save may rely on it."""
    async def scenario():
        storage = _FailsOnce(tmp_path, erases=True)
        async with database() as (_, sessions):
            seed = await _seed(sessions, storage)
            async with sessions() as db:
                assert (await sweep_orphan_blobs(db=db, storage=storage)).failed == 1
            async with sessions() as db:
                assert len((await _missing(seed, db)).missing) == 2
            async with sessions() as db:
                with pytest.raises(HTTPException) as refused:
                    await _save(seed, db)
                assert refused.value.status_code == 409
            for content in (PROJECT_BYTES, KICK_BYTES):
                async with sessions() as db:
                    await _upload(seed, db, storage, content)
            async with sessions() as db:
                assert (await _missing(seed, db)).missing == []
            # as recent as a first upload: the cleanup leaves it time to be used
            async with sessions() as db:
                assert (await sweep_orphan_blobs(db=db, storage=storage)).scanned == 0
            async with sessions() as db:
                await _save(seed, db)
            assert await _ref_counts(sessions) == [1, 1]
            assert await _stored_files(sessions, storage) == {PROJECT_BYTES, KICK_BYTES}
    asyncio.run(scenario())


def test_cleanup_leaves_a_file_uploaded_again_since_it_was_listed(tmp_path, monkeypatch):
    async def scenario():
        storage = _FailsOnce(tmp_path, erases=True)
        async with database() as (_, sessions):
            seed = await _seed(sessions, storage)
            async with sessions() as db:
                await sweep_orphan_blobs(db=db, storage=storage)  # leaves one file marked
            mark_unused = blob_gc._mark_unused

            async def mark_after_the_uploads(db, **kwargs):
                for content in (PROJECT_BYTES, KICK_BYTES):
                    async with sessions() as other:
                        await _upload(seed, other, storage, content)
                return await mark_unused(db, **kwargs)

            monkeypatch.setattr(blob_gc, "_mark_unused", mark_after_the_uploads)
            async with sessions() as db:
                result = await sweep_orphan_blobs(db=db, storage=storage)
            assert (result.scanned, result.deleted) == (1, 0)
            assert await _stored_files(sessions, storage) == {PROJECT_BYTES, KICK_BYTES}
    asyncio.run(scenario())


def test_deleting_a_version_while_its_child_is_saved_does_not_deadlock(tmp_path):
    async def scenario():
        storage = LocalFilesystemStorageService(tmp_path)
        async with database() as (engine, sessions):
            seed = await _seed(sessions, storage, versions=1)
            [parent_id] = seed.version_ids
            async with sessions() as saving, sessions() as deleting:
                # The save holds the blobs; its new row, sent at the commit, then checks its parent.
                reached, release = asyncio.Event(), asyncio.Event()
                commit = saving.commit

                async def gated_commit():
                    reached.set()
                    await release.wait()
                    await commit()

                saving.commit = gated_commit
                deleting_pid = await backend_pid(deleting)
                save = asyncio.create_task(_save(seed, saving, parent_id))
                await asyncio.wait_for(reached.wait(), timeout=5)
                delete = asyncio.create_task(delete_version(parent_id, current_user=seed.owner, db=deleting))
                await wait_until_locked(engine, deleting_pid)
                release.set()
                await asyncio.wait_for(asyncio.gather(save, delete), timeout=10)
            assert await _ref_counts(sessions) == [1, 1]
    asyncio.run(scenario())
