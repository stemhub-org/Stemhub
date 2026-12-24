"""How versions link to one another: where a branch starts, what an accepted
proposal brings in, and saves made without knowing the latest version."""
import asyncio
import uuid
from functools import wraps
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from history_helpers import SHA, save, seed, start_branch
from pg_helpers import backend_pid, database, requires_postgres, wait_until_locked
from stemhub.account_deletion import erase_account
from stemhub.models import Blob, Branch, Project, Version
from stemhub.routers.branches import delete_branch
from stemhub.routers.pull_requests import accept_pull_request, create_pull_request, get_pull_request_diff
from stemhub.routers.versions import delete_version, get_version, update_version
from stemhub.schemas import PullRequestCreate, VersionUpdate

pytestmark = requires_postgres


def on_a_project(scenario):
    @wraps(scenario)
    def run():
        async def body():
            async with database() as (engine, sessions):
                await scenario(engine, sessions, await seed(sessions))
        asyncio.run(body())
    # pytest must not take the scenario's parameters for fixtures.
    del run.__wrapped__
    return run


async def _open_pull_request(sessions, user, project, source, target):
    async with sessions() as db:
        return await create_pull_request(
            project.id,
            PullRequestCreate(source_branch_id=source.id, target_branch_id=target.id, title="Bring in"),
            current_user=user, db=db,
        )


async def _accept(sessions, user, pull_request):
    async with sessions() as db:
        await accept_pull_request(pull_request.id, current_user=user, db=db)


async def _latest(sessions, branch) -> Version:
    async with sessions() as db:
        query = select(Version).where(Version.branch_id == branch.id).order_by(Version.created_at.desc()).limit(1)
        return (await db.execute(query)).scalar_one()


# ── Where a branch starts ──


@on_a_project
async def test_a_branch_records_where_it_started_and_its_first_save_follows_it(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    feature = await start_branch(sessions, site.editor, site.project, start=first.id)
    assert feature.start_version_id == first.id

    saved = await save(sessions, site.editor, feature, parent_version_id=first.id, expected_head_version_id=first.id)
    assert (saved.branch_id, saved.parent_version_id) == (feature.id, first.id)


@on_a_project
async def test_a_branch_only_starts_from_a_live_version_of_its_project(_, sessions, site):
    foreign = await save(sessions, site.owner, site.elsewhere)
    deleted = await save(sessions, site.owner, site.main)
    async with sessions() as db:
        await delete_version(deleted.id, current_user=site.owner, db=db)
    for start in (foreign.id, deleted.id, uuid.uuid4()):
        with pytest.raises(HTTPException) as refused:
            await start_branch(sessions, site.owner, site.project, start=start)
        assert refused.value.status_code == 400


@on_a_project
async def test_a_starting_version_stays_readable_once_its_branch_is_deleted(_, sessions, site):
    source = await start_branch(sessions, site.owner, site.project, start=None, name="source")
    used, unused = await save(sessions, site.owner, source), await save(sessions, site.owner, source)
    await start_branch(sessions, site.owner, site.project, start=used.id)
    async with sessions() as db:
        await delete_branch(source.id, current_user=site.owner, db=db)

    async with sessions() as db:
        assert (await get_version(used.id, current_user=site.viewer, db=db)).id == used.id
        with pytest.raises(HTTPException) as hidden:
            await get_version(unused.id, current_user=site.owner, db=db)
        assert hidden.value.status_code == 404


@on_a_project
async def test_a_version_that_is_all_a_branch_has_cannot_be_deleted(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    feature = await start_branch(sessions, site.owner, site.project, start=first.id)

    async def delete():
        async with sessions() as db:
            await delete_version(first.id, current_user=site.owner, db=db)

    with pytest.raises(HTTPException) as refused:
        await delete()
    assert refused.value.status_code == 409
    await save(sessions, site.owner, feature, parent_version_id=first.id)
    await delete()


@on_a_project
async def test_a_parent_from_another_branch_is_refused(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    later = await save(sessions, site.owner, site.main)
    feature = await start_branch(sessions, site.owner, site.project, start=first.id)
    with pytest.raises(HTTPException) as refused:
        await save(sessions, site.owner, feature, parent_version_id=later.id)
    assert refused.value.status_code == 400


# ── Outdated saves ──


@on_a_project
async def test_a_save_made_without_the_latest_version_is_refused(_, sessions, site):
    first = await save(sessions, site.owner, site.main, expected_head_version_id=None)
    second = await save(sessions, site.editor, site.main, expected_head_version_id=first.id)

    for known in (first.id, None):
        with pytest.raises(HTTPException) as refused:
            await save(sessions, site.owner, site.main, parent_version_id=first.id, expected_head_version_id=known)
        assert refused.value.status_code == 409
        assert refused.value.detail == {"error": "outdated_save", "head_version_id": str(second.id)}
    # The StemHub plugin doesn't say what it knows: its saves still go through.
    assert await save(sessions, site.owner, site.main, parent_version_id=first.id)


@on_a_project
async def test_of_two_saves_at_once_only_the_first_goes_through(engine, sessions, site):
    first = await save(sessions, site.owner, site.main)
    async with sessions() as winning, sessions() as losing:
        reached, release = asyncio.Event(), asyncio.Event()
        commit = winning.commit

        async def gated_commit():
            reached.set()
            await release.wait()
            await commit()

        winning.commit = gated_commit
        winner = asyncio.create_task(save(sessions, site.owner, site.main, db=winning, expected_head_version_id=first.id))
        await asyncio.wait_for(reached.wait(), timeout=5)
        losing_pid = await backend_pid(losing)
        loser = asyncio.create_task(save(sessions, site.editor, site.main, db=losing, expected_head_version_id=first.id))
        await wait_until_locked(engine, losing_pid)
        release.set()
        await asyncio.wait_for(winner, timeout=5)
        with pytest.raises(HTTPException) as refused:
            await asyncio.wait_for(loser, timeout=5)
    assert refused.value.detail["error"] == "outdated_save"


@on_a_project
async def test_sending_a_save_again_returns_the_version_already_created(_, sessions, site):
    fields = {"version_id": uuid.uuid4(), "expected_head_version_id": None}
    first = await save(sessions, site.owner, site.main, **fields)
    again = await save(sessions, site.owner, site.main, **fields)

    assert first.id == again.id == fields["version_id"]
    async with sessions() as db:
        assert (await db.execute(select(func.count()).select_from(Version))).scalar_one() == 1
        count = select(Blob.ref_count).where(Blob.project_id == site.project.id, Blob.sha256 == SHA)
        assert (await db.execute(count)).scalar_one() == 1
    # Someone else's id, or one of another branch, is never answered with that version.
    feature = await start_branch(sessions, site.owner, site.project, start=None)
    for user, branch in ((site.editor, site.main), (site.owner, feature)):
        with pytest.raises(HTTPException) as refused:
            await save(sessions, user, branch, version_id=first.id)
        assert refused.value.status_code == 409


# ── Accepting a proposal ──


@on_a_project
async def test_an_accepted_proposal_has_both_versions_as_parents(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    feature = await start_branch(sessions, site.editor, site.project, start=first.id)
    proposed = await save(sessions, site.editor, feature, parent_version_id=first.id)
    await _accept(sessions, site.owner, await _open_pull_request(sessions, site.editor, site.project, feature, site.main))

    promoted = await _latest(sessions, site.main)
    assert (promoted.parent_version_id, promoted.merged_version_id) == (first.id, proposed.id)


@on_a_project
async def test_a_branch_with_nothing_of_its_own_cannot_be_accepted(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    feature = await start_branch(sessions, site.owner, site.project, start=first.id)
    pull_request = await _open_pull_request(sessions, site.owner, site.project, feature, site.main)
    with pytest.raises(HTTPException) as refused:
        await _accept(sessions, site.owner, pull_request)
    assert refused.value.status_code == 409


@on_a_project
async def test_a_proposal_to_an_untouched_branch_compares_with_where_it_started(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    stable = await start_branch(sessions, site.owner, site.project, start=first.id, name="stable")
    latest = await save(sessions, site.owner, site.main)
    pull_request = await _open_pull_request(sessions, site.owner, site.project, site.main, stable)
    assert pull_request.target_head_version_id == first.id
    async with sessions() as db:
        diff = await get_pull_request_diff(pull_request.id, current_user=site.owner, db=db, storage=None)
    assert diff.status not in ("no_target_version", "target_moved")

    await _accept(sessions, site.owner, pull_request)
    promoted = await _latest(sessions, stable)
    assert (promoted.parent_version_id, promoted.merged_version_id) == (first.id, latest.id)


@on_a_project
async def test_accepting_waits_for_a_save_to_the_target_then_refuses(engine, sessions, site):
    feature = await start_branch(sessions, site.owner, site.project, start=None)
    await save(sessions, site.owner, feature)
    pull_request = await _open_pull_request(sessions, site.owner, site.project, feature, site.main)
    async with sessions() as saving, sessions() as accepting:
        reached, release = asyncio.Event(), asyncio.Event()
        commit = saving.commit

        async def gated_commit():
            reached.set()
            await release.wait()
            await commit()

        saving.commit = gated_commit
        saved = asyncio.create_task(save(sessions, site.editor, site.main, db=saving))
        await asyncio.wait_for(reached.wait(), timeout=5)
        accepting_pid = await backend_pid(accepting)
        accepted = asyncio.create_task(accept_pull_request(pull_request.id, current_user=site.owner, db=accepting))
        await wait_until_locked(engine, accepting_pid)
        release.set()
        await asyncio.wait_for(saved, timeout=5)
        with pytest.raises(HTTPException) as refused:
            await asyncio.wait_for(accepted, timeout=5)
    assert refused.value.status_code == 409


# ── Messages ──


@on_a_project
async def test_a_message_is_edited_by_its_author_or_an_admin(_, sessions, site):
    by_owner = await save(sessions, site.owner, site.main, message="v1")
    by_editor = await save(sessions, site.editor, site.main)

    async def edit(user, version, message):
        async with sessions() as db:
            return (await update_version(version.id, VersionUpdate(message=message), current_user=user, db=db)).message

    assert await edit(site.editor, by_editor, "  Louder kick ") == "Louder kick"
    assert await edit(site.owner, by_editor, "Even louder") == "Even louder"
    assert await edit(site.owner, by_owner, "  ") is None
    for user, status in ((site.editor, 403), (site.viewer, 404)):
        with pytest.raises(HTTPException) as refused:
            await edit(user, by_owner, "Mine now")
        assert refused.value.status_code == status


# ── Erasing the account ──


@on_a_project
async def test_an_account_with_linked_branches_and_versions_can_be_erased(_, sessions, site):
    first = await save(sessions, site.owner, site.main)
    feature = await start_branch(sessions, site.owner, site.project, start=first.id)
    await save(sessions, site.owner, feature, parent_version_id=first.id)
    await _accept(sessions, site.owner, await _open_pull_request(sessions, site.owner, site.project, feature, site.main))

    async with sessions() as db:
        assert await erase_account(db, MagicMock(), site.owner)
    async with sessions() as db:
        for model in (Version, Branch, Project):
            assert (await db.execute(select(func.count()).select_from(model))).scalar_one() == 0
