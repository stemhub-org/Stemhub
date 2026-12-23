"""StemHub's files, whatever store holds them.

``Blob.storage_uri`` says where a file is as ``<store>:<key>``. New files go to
the primary store; the others stay readable where they are, so changing
provider never has to happen in one go (see ``migrate.py``).
"""
from __future__ import annotations

import hashlib
import os
import tempfile
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO
from uuid import UUID

from .errors import StorageChecksumError, StorageConfigurationError, StorageNotFoundError
from .object_store import FetchedFile, ObjectStore

DOWNLOAD_URL_TTL_SECONDS = 15 * 60
_CHUNK_BYTES = 1024 * 1024


@dataclass(frozen=True)
class StoredObject:
    path: str
    size_bytes: int
    checksum_sha256: str


@dataclass(frozen=True)
class Location:
    store: str
    key: str

    def __str__(self) -> str:
        return f"{self.store}:{self.key}"

    @classmethod
    def parse(cls, storage_uri: str) -> Location:
        """Also reads the two older forms: ``gcs://<bucket>/<key>``, and a bare
        key for a file on disk."""
        if storage_uri.startswith("gcs://"):
            return cls("gcs", storage_uri.removeprefix("gcs://").partition("/")[2])
        store, separator, key = storage_uri.partition(":")
        return cls(store, key) if separator else cls("localfs", storage_uri)


def _no_other_store(name: str) -> ObjectStore:
    raise StorageConfigurationError(f"Storage {name!r} is not configured")


class StorageService:
    def __init__(self, primary: ObjectStore, open_store: Callable[[str], ObjectStore] = _no_other_store) -> None:
        """``open_store`` gives the store of files that aren't in the primary one."""
        self.primary = primary
        self._open_store = open_store

    # ── Blobs ──

    def store_blob(
        self, *, project_id: UUID, source: BinaryIO, expected_sha256: str | None = None
    ) -> StoredObject:
        """Store a blob and return its SHA-256, size, and storage_uri (StoredObject.path).

        With ``expected_sha256``, other bytes raise StorageChecksumError before
        anything is written: what is stored under their real hash isn't touched.
        """
        with _temporary_copy(source) as (copy, size_bytes, sha256):
            if expected_sha256 is not None and sha256 != expected_sha256:
                raise StorageChecksumError(expected=expected_sha256, actual=sha256)
            # Fan out by first 2 hex chars to keep any single "directory" small.
            return self._put(f"projects/{project_id}/blobs/{sha256[:2]}/{sha256}", copy, size_bytes, sha256)

    def fetch_blob(self, storage_uri: str) -> FetchedFile:
        location = Location.parse(storage_uri)
        return self._store(location).fetch(location.key)

    def delete_blob(self, storage_uri: str) -> None:
        location = Location.parse(storage_uri)
        self._store(location).delete(location.key)

    def blob_download_url(self, storage_uri: str) -> str | None:
        """A temporary link to the bytes, or None if the API has to send them itself."""
        location = Location.parse(storage_uri)
        return self._store(location).download_url(location.key, ttl_seconds=DOWNLOAD_URL_TTL_SECONDS)

    # ── Project previews: one audio file per project, always in the primary store ──

    def store_project_preview(self, *, project_id: UUID, filename: str, source: BinaryIO) -> StoredObject:
        prefix = preview_prefix(project_id)
        key = f"{prefix}{Path(filename).name or 'preview.wav'}"
        with _temporary_copy(source) as (copy, size_bytes, sha256):
            stored = self._put(key, copy, size_bytes, sha256)
        # The former one goes last, so a failed upload doesn't lose it.
        for former in [other for other in self.primary.list(prefix) if other != key]:
            self.primary.delete(former)
        return stored

    def has_project_preview(self, project_id: UUID) -> bool:
        return next(iter(self.primary.list(preview_prefix(project_id))), None) is not None

    def fetch_project_preview(self, project_id: UUID) -> FetchedFile:
        key = next(iter(self.primary.list(preview_prefix(project_id))), None)
        if key is None:
            raise StorageNotFoundError("Project preview not found")
        return self.primary.fetch(key)

    def delete_project_preview(self, project_id: UUID) -> None:
        for key in list(self.primary.list(preview_prefix(project_id))):
            self.primary.delete(key)

    # ── Internals ──

    def _put(self, key: str, file: Path, size_bytes: int, sha256: str) -> StoredObject:
        self.primary.put(key, file)
        return StoredObject(str(Location(self.primary.name, key)), size_bytes, sha256)

    def _store(self, location: Location) -> ObjectStore:
        return self.primary if location.store == self.primary.name else self._open_store(location.store)


def preview_prefix(project_id: UUID) -> str:
    return f"projects/{project_id}/preview/"


@contextmanager
def _temporary_copy(source: BinaryIO):
    """Copy the stream to a file, measuring it on the way: (path, size, SHA-256)."""
    if hasattr(source, "seek"):
        source.seek(0)
    checksum = hashlib.sha256()
    size_bytes = 0
    handle, name = tempfile.mkstemp(prefix="stemhub-upload-")
    path = Path(name)
    try:
        with os.fdopen(handle, "wb") as output:
            while chunk := source.read(_CHUNK_BYTES):
                checksum.update(chunk)
                size_bytes += len(chunk)
                output.write(chunk)
        yield path, size_bytes, checksum.hexdigest()
    finally:
        path.unlink(missing_ok=True)
