"""Reading a branch's history page by page (stemhub.version_history)."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy import update

from history_helpers import save
from pg_helpers import requires_postgres
from stemhub.mixer_diff import Mixer
from stemhub.models import Version
from stemhub.routers import versions as versions_module
from stemhub.routers.versions import delete_version, list_version_diff_history, list_versions
from test_version_history import on_a_project

pytestmark = requires_postgres

START = datetime(2026, 12, 1, tzinfo=timezone.utc)


async def _save_versions(sessions, site, count: int, *, same_time: bool = False) -> list[uuid.UUID]:
    """Saves ``count`` versions on main; their ids, newest first."""
    ids = []
    for index in range(count):
        version = await save(sessions, site.owner, site.main)
        async with sessions() as db:
            created_at = START if same_time else START + timedelta(minutes=index)
            await db.execute(update(Version).where(Version.id == version.id).values(created_at=created_at))
            await db.commit()
        ids.append(version.id)
    return sorted(ids, reverse=True) if same_time else ids[::-1]


async def _page(sessions, site, *, branch=None, limit=None, before=None) -> list[uuid.UUID]:
    async with sessions() as db:
        versions = await list_versions(
            (branch or site.main).id, limit=limit, before=before, current_user=site.viewer, db=db
        )
        return [version.id for version in versions]


async def _history(sessions, site, *, limit=None, before=None) -> list[tuple]:
    async with sessions() as db:
        entries = await list_version_diff_history(
            site.main.id, limit=limit, before=before, current_user=site.viewer, db=db, storage=None
        )
        return [(entry.version.id, entry.compared_to_version_id, entry.status) for entry in entries]


@pytest.mark.parametrize("same_time", [False, True])
def test_pages_follow_each_other_without_a_gap_or_a_repeat(same_time):
    @on_a_project
    async def scenario(_, sessions, site):
        ids = await _save_versions(sessions, site, 5, same_time=same_time)
        assert await _page(sessions, site) == ids
        assert await _page(sessions, site, limit=2) == ids[:2]
        assert await _page(sessions, site, limit=2, before=ids[1]) == ids[2:4]
        assert await _page(sessions, site, limit=2, before=ids[3]) == ids[4:]
        assert await _page(sessions, site, limit=2, before=ids[4]) == []

    scenario()


@on_a_project
async def test_the_next_page_is_the_same_after_a_save_or_a_deletion(_, sessions, site):
    ids = await _save_versions(sessions, site, 4)
    await save(sessions, site.owner, site.main)
    async with sessions() as db:
        await delete_version(ids[1], current_user=site.owner, db=db)
    assert await _page(sessions, site, limit=2, before=ids[1]) == ids[2:]


@on_a_project
async def test_a_page_starts_from_a_version_of_the_branch(_, sessions, site):
    elsewhere = await save(sessions, site.owner, site.elsewhere)
    for before in (elsewhere.id, uuid.uuid4()):
        with pytest.raises(HTTPException) as refused:
            await _page(sessions, site, before=before)
        assert refused.value.status_code == 404


def test_a_page_compares_its_versions_as_the_whole_history_does(monkeypatch):
    loaded = []

    async def load_mixer(*, version, **_):
        loaded.append(version.id)
        return Mixer(inserts=())

    monkeypatch.setattr(versions_module, "_load_mixer_for_compare", load_mixer)

    @on_a_project
    async def scenario(_, sessions, site):
        ids = await _save_versions(sessions, site, 5)
        foreign = await save(sessions, site.owner, site.elsewhere)
        async with sessions() as db:
            # Saved from the oldest version, two pages away...
            await db.execute(update(Version).where(Version.id == ids[0]).values(parent_version_id=ids[4]))
            # ... and from a version of another branch, so compared to the one before it.
            await db.execute(update(Version).where(Version.id == ids[2]).values(parent_version_id=foreign.id))
            await db.commit()

        whole = await _history(sessions, site)
        assert whole == [
            (ids[0], ids[4], "compared"),
            (ids[1], ids[2], "compared"),
            (ids[2], ids[3], "compared"),
            (ids[3], ids[4], "compared"),
            (ids[4], None, "initial"),
        ]
        async with sessions() as db:
            # The clocks of two servers may differ: a version can look older than its parent.
            await db.execute(update(Version).where(Version.id == ids[4]).values(parent_version_id=ids[0]))
            await db.commit()
        assert await _history(sessions, site, limit=2, before=ids[3]) == [(ids[4], ids[0], "compared")]
        async with sessions() as db:
            await db.execute(update(Version).where(Version.id == ids[4]).values(parent_version_id=None))
            await db.commit()

        loaded.clear()
        assert await _history(sessions, site, limit=2) == whole[:2]
        # Only what the page needs is read.
        assert sorted(loaded) == sorted([ids[0], ids[4], ids[1], ids[2]])
        assert await _history(sessions, site, limit=2, before=ids[1]) == whole[2:4]
        assert await _history(sessions, site, limit=2, before=ids[3]) == whole[4:]

    scenario()
