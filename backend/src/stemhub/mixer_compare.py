"""Comparing the mixers of two versions, whatever their DAW.

Shared by the version history (routers/versions.py) and the pull request diff
(routers/pull_requests.py), so both describe a mixer change the same way.
"""
import logging
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from stemhub.daws import ProjectReadError, adapter_for, readable_daws
from stemhub.manifests import blob_refs
from stemhub.mixer_diff import MIXER_SECTIONS, Mixer, MixerDiffResult, mixer_from_project_model
from stemhub.models import Version
from stemhub.project_model.cache import model_for_version
from stemhub.schemas import MixerDiffChange, MixerDiffSummary
from stemhub.storage import StorageError, StorageService

logger = logging.getLogger(__name__)


def why_not_comparable(base: Version, target: Version) -> str | None:
    """What prevents comparing two versions whatever their files hold, if anything."""
    adapters = (adapter_for(base), adapter_for(target))
    if any(adapter is None or adapter.reader is None for adapter in adapters):
        return f"Only {readable_daws()} projects can be compared"
    if adapters[0] is not adapters[1]:
        return "Only projects of the same DAW can be compared"
    return None


def _mixer_read_error_detail(exc: Exception) -> str:
    if isinstance(exc, ProjectReadError):
        return str(exc)
    if isinstance(exc, StorageError):
        # The provider's own message can name the bucket or its address.
        logger.error("Couldn't read a project file from storage", exc_info=exc)
        return "The project file of this version can't be read from storage right now."
    # Not its message, which can hold parts of the project.
    logger.error("Couldn't read a project file: %s", type(exc).__name__)
    return "The project file of this version could not be read. Retry shortly."


async def load_mixer_for_compare(
    *,
    version: Version,
    project_id: UUID,
    db: AsyncSession,
    storage: StorageService,
) -> Mixer:
    project_file, _ = blob_refs(version.manifest_json)
    if project_file is None:
        raise HTTPException(status_code=422, detail="This version has no project file to compare.")

    try:
        document = await model_for_version(
            version=version, project_id=project_id, db=db, storage=storage, sections=MIXER_SECTIONS
        )
        return mixer_from_project_model(document, sha256=project_file.sha256, size_bytes=project_file.size_bytes)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=_mixer_read_error_detail(exc)) from exc


def mixer_diff_summary(diff_result: MixerDiffResult) -> MixerDiffSummary:
    return MixerDiffSummary(
        total_changes=diff_result.summary.total_changes,
        inserts_changed=diff_result.summary.inserts_changed,
        slots_changed=diff_result.summary.slots_changed,
        parameter_changes=diff_result.summary.parameter_changes,
    )


def mixer_diff_changes(diff_result: MixerDiffResult) -> list[MixerDiffChange]:
    return [
        MixerDiffChange(
            type=change.type,
            insert_index=change.insert_index,
            insert_name=change.insert_name,
            slot_index=change.slot_index,
            before=change.before,
            after=change.after,
            message=change.message,
        )
        for change in diff_result.changes
    ]
