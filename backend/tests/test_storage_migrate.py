"""Changing provider while the site runs (stemhub/storage/migrate.py)."""
import asyncio
import hashlib
import io
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from sqlalchemy import select, update

from pg_helpers import backend_pid, database, requires_postgres, wait_until_locked
from stemhub.account_deletion import erase_account
from stemhub.models import Blob, Project, User
from stemhub.storage import DiskStore, StorageConfigurationError, StorageError, StorageService
from stemhub.storage import migrate as migration
from stemhub.storage.migrate import migrate
from storage_helpers import opened_store

pytestmark = requires_postgres

CONTENTS = (b"project file", b"kick")


async def _seed(sessions, storage: StorageService):
    async with sessions() as db:
        owner = User(email="owner@example.com", username="owner", password_hash="unused")
        db.add(owner)
        await db.flush()
        project = Project(owner_id=owner.id, name="Night Drive")
        db.add(project)
        await db.flush()
        for content in CONTENTS:
            stored = storage.store_blob(project_id=project.id, source=io.BytesIO(content))
            # The form locations had on disk before they named their store.
            db.add(Blob(project_id=project.id, sha256=stored.checksum_sha256, size_bytes=stored.size_bytes,
                        storage_uri=stored.path.removeprefix("localfs:"), ref_count=1))
        storage.store_project_preview(project_id=project.id, filename="mix.mp3", source=io.BytesIO(b"preview"))
        await db.commit()
        return SimpleNamespace(owner=owner, project_id=project.id)


async def _uris(sessions) -> list[str]:
    async with sessions() as db:
        return list((await db.execute(select(Blob.storage_uri))).scalars().all())


def _contents(storage: StorageService, uris: list[str]) -> set[bytes]:
    contents = set()
    for uri in uris:
        with storage.fetch_blob(uri) as path:
            contents.add(path.read_bytes())
    return contents


def _run(tmp_path, scenario, target: str = "s3"):
    """Runs the scenario with files in a former store and a new, empty, primary one."""
    async def run(store):
        former = DiskStore(tmp_path / "former")
        async with database() as (engine, sessions):
            seed = await _seed(sessions, StorageService(former))
            await scenario(SimpleNamespace(
                engine=engine, sessions=sessions, former=former, seed=seed,
                storage=StorageService(store, {"localfs": former}.__getitem__),
            ))

    with opened_store(target, tmp_path) as store:
        asyncio.run(run(store))


@pytest.mark.parametrize("target", ["s3", "gcs"])
def test_every_file_is_copied_once_and_the_originals_stay(target, tmp_path):
    async def scenario(site):
        originals = list(site.former.list(""))

        result = await migrate(site.sessions, site.storage, site.former)

        assert (result.copied, result.failed, result.remaining) == (3, 0, 0)
        uris = await _uris(site.sessions)
        assert all(uri.startswith(f"{target}:") for uri in uris)
        assert _contents(site.storage, uris) == set(CONTENTS)
        with site.storage.fetch_project_preview(site.seed.project_id) as path:
            assert (path.suffix, path.read_bytes()) == (".mp3", b"preview")
        assert list(site.former.list("")) == originals
        again = await migrate(site.sessions, site.storage, site.former)
        assert (again.copied, again.failed, again.remaining) == (0, 0, 0)
    _run(tmp_path, scenario, target)


def test_a_file_that_cannot_be_copied_stays_readable_and_is_retried(tmp_path):
    async def scenario(site):
        refused = hashlib.sha256(CONTENTS[0]).hexdigest()
        store = site.storage.primary
        put = store.put

        def refuse_one(key, source):
            if key.endswith(refused):
                raise StorageError("unavailable")
            put(key, source)

        store.put = refuse_one
        result = await migrate(site.sessions, site.storage, site.former)
        assert (result.copied, result.failed, result.remaining) == (2, 1, 1)
        assert _contents(site.storage, await _uris(site.sessions)) == set(CONTENTS)

        store.put = put
        result = await migrate(site.sessions, site.storage, site.former)
        assert (result.copied, result.remaining) == (1, 0)
    _run(tmp_path, scenario)


def test_a_damaged_file_is_not_copied(tmp_path):
    async def scenario(site):
        [damaged, _] = await _uris(site.sessions)
        (site.former.root / damaged).write_bytes(b"damaged")

        result = await migrate(site.sessions, site.storage, site.former)

        assert (result.copied, result.failed, result.remaining) == (2, 1, 1)
        assert damaged in await _uris(site.sessions)
    _run(tmp_path, scenario)


def test_a_file_being_erased_is_not_copied_but_reported(tmp_path):
    async def scenario(site):
        async with site.sessions() as db:
            await db.execute(update(Blob).values(erasing_since=datetime.now(timezone.utc) - timedelta(days=1)))
            await db.commit()
        result = await migrate(site.sessions, site.storage, site.former)
        assert (result.copied, result.failed, result.remaining) == (1, 0, 2)
    _run(tmp_path, scenario)


def test_a_preview_uploaded_since_the_change_is_kept(tmp_path):
    async def scenario(site):
        site.storage.store_project_preview(
            project_id=site.seed.project_id, filename="new.wav", source=io.BytesIO(b"new")
        )
        await migrate(site.sessions, site.storage, site.former)
        with site.storage.fetch_project_preview(site.seed.project_id) as path:
            assert path.read_bytes() == b"new"
    _run(tmp_path, scenario)


def test_an_account_erased_during_the_copy_leaves_nothing_in_the_new_store(tmp_path, monkeypatch):
    async def scenario(site):
        async with site.sessions() as erasing, site.sessions() as copying:
            # The copy of a file starts once the erasure has read where the files are.
            reached, release = asyncio.Event(), asyncio.Event()
            commit = erasing.commit

            async def gated_commit():
                reached.set()
                await release.wait()
                await commit()

            erasing.commit = gated_commit
            erasure = asyncio.create_task(erase_account(erasing, site.storage, site.seed.owner))
            await asyncio.wait_for(reached.wait(), timeout=5)
            copying_pid = await backend_pid(copying)
            copy = asyncio.create_task(migration._copy_blob(
                copying, site.storage, site.former, site.seed.project_id, hashlib.sha256(CONTENTS[0]).hexdigest()
            ))
            await wait_until_locked(site.engine, copying_pid)
            release.set()
            assert await asyncio.wait_for(erasure, timeout=5) is True
            assert await asyncio.wait_for(copy, timeout=5) is False
        assert list(site.storage.primary.list("")) == []
    _run(tmp_path, scenario)


def test_copying_a_store_to_itself_is_refused(tmp_path):
    async def scenario(site):
        with pytest.raises(StorageConfigurationError):
            await migrate(site.sessions, StorageService(site.former), site.former)
    _run(tmp_path, scenario)


def test_the_command_copies_nothing_when_the_new_provider_is_not_the_one_set_up(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "localfs")
    monkeypatch.setenv("STEMHUB_STORAGE_ROOT", str(tmp_path))
    assert asyncio.run(migration._main("gcs", "s3")) == 2
    assert "nothing copied" in capsys.readouterr().err
