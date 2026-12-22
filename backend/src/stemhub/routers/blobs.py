"""Content-addressed blob endpoints.

See docs/content-addressed-storage.md for the design rationale.
"""
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from stemhub.auth import get_current_user
from stemhub.database import get_db
from stemhub.models import Blob, User
from stemhub.storage import StorageChecksumError, StorageNotFoundError, StorageService, get_storage_service

from ._project_access import (
    get_project_with_read_access,
    get_project_with_write_access,
)

router = APIRouter(prefix="/projects/{project_id}/blobs", tags=["blobs"])

# Cap on how many sha256s a client can query per check-missing request.
# Prevents an unbounded IN (...) query from a single request.
CHECK_MISSING_MAX_ITEMS = 1000


class CheckMissingRequest(BaseModel):
    sha256s: list[str] = Field(default_factory=list, max_length=CHECK_MISSING_MAX_ITEMS)


class CheckMissingResponse(BaseModel):
    missing: list[str]


class BlobResponse(BaseModel):
    sha256: str
    size_bytes: int
    mime_type: str | None = None


def _validate_sha256(candidate: str) -> str:
    normalized = candidate.strip().lower()
    if len(normalized) != 64 or any(c not in "0123456789abcdef" for c in normalized):
        raise HTTPException(status_code=400, detail=f"Invalid sha256: {candidate!r}")
    return normalized


@router.post("/check-missing", response_model=CheckMissingResponse)
async def check_missing(
    project_id: UUID,
    payload: CheckMissingRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CheckMissingResponse:
    await get_project_with_write_access(
        project_id=project_id, current_user=current_user, db=db
    )
    requested = [_validate_sha256(s) for s in payload.sha256s]
    if not requested:
        return CheckMissingResponse(missing=[])

    result = await db.execute(
        select(Blob.sha256).where(
            Blob.project_id == project_id,
            Blob.sha256.in_(requested),
            Blob.erasing_since.is_(None),
        )
    )
    present = {row[0] for row in result.all()}
    return CheckMissingResponse(missing=[s for s in requested if s not in present])


@router.put("/{sha256}", response_model=BlobResponse)
async def upload_blob(
    project_id: UUID,
    sha256: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
) -> BlobResponse:
    expected_sha = _validate_sha256(sha256)
    await get_project_with_write_access(
        project_id=project_id, current_user=current_user, db=db
    )

    existing = await db.execute(
        select(Blob)
        .where(Blob.project_id == project_id, Blob.sha256 == expected_sha)
        # The cleanup may be erasing it: wait for the outcome.
        .with_for_update()
    )
    existing_blob = existing.scalar_one_or_none()
    if existing_blob is not None and existing_blob.erasing_since is None:
        return BlobResponse(
            sha256=existing_blob.sha256,
            size_bytes=existing_blob.size_bytes,
            mime_type=existing_blob.mime_type,
        )

    # Write bytes to storage first, then the DB row. If the process dies between
    # the two steps, the storage object is orphaned (no DB row references it).
    # This is acceptable: the GC sweep for blobs with ref_count == 0 (see
    # docs/content-addressed-storage.md) will reclaim it after the grace window.
    # The reverse order (DB first) would produce 404s on download and is worse.
    try:
        stored = storage.store_blob(project_id=project_id, source=file.file, expected_sha256=expected_sha)
    except StorageChecksumError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if existing_blob is not None:
        # Its erasure was cut short (see blob_gc.py). It is as new as a first
        # upload, so the cleanup leaves the save time to use it.
        existing_blob.storage_uri = stored.path
        existing_blob.erasing_since = None
        existing_blob.created_at = datetime.now(timezone.utc)
        await db.commit()
        return BlobResponse(
            sha256=expected_sha,
            size_bytes=stored.size_bytes,
            mime_type=existing_blob.mime_type,
        )

    blob = Blob(
        project_id=project_id,
        sha256=expected_sha,
        size_bytes=stored.size_bytes,
        mime_type=file.content_type,
        storage_uri=stored.path,
        ref_count=0,
    )
    db.add(blob)
    await db.commit()

    return BlobResponse(
        sha256=blob.sha256,
        size_bytes=blob.size_bytes,
        mime_type=blob.mime_type,
    )


@router.get("/{sha256}")
async def download_blob(
    project_id: UUID,
    sha256: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    expected_sha = _validate_sha256(sha256)
    await get_project_with_read_access(
        project_id=project_id, current_user=current_user, db=db
    )

    result = await db.execute(
        select(Blob).where(Blob.project_id == project_id, Blob.sha256 == expected_sha)
    )
    blob = result.scalar_one_or_none()
    if blob is None:
        raise HTTPException(status_code=404, detail="File not found")

    # Backends that support presigned URLs (e.g. GCS) return one and we
    # redirect the client to it — bytes never flow through the API server.
    presigned = storage.get_blob_download_url(blob.storage_uri)
    if presigned is not None:
        return RedirectResponse(url=presigned, status_code=307)

    try:
        path = storage.resolve_blob_path(blob.storage_uri)
    except StorageNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    return FileResponse(
        path=str(path),
        media_type=blob.mime_type or "application/octet-stream",
        headers={"X-Blob-SHA256": blob.sha256},
    )
