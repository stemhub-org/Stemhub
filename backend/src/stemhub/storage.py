import functools
import hashlib
import json
import logging
import os
import tempfile
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO
from uuid import UUID

try:
    from google.cloud import storage as _gcs_storage
except ImportError:  # pragma: no cover - exercised via integration/configuration tests
    _gcs_storage = None

logger = logging.getLogger(__name__)

STORAGE_ROOT_ENV = "STEMHUB_STORAGE_ROOT"
# Deprecated name of STORAGE_ROOT_ENV, still read as a fallback.
LEGACY_STORAGE_ROOT_ENV = "STEMHUB_ARTIFACTS_ROOT"


class StorageError(Exception):
    pass


class StorageNotFoundError(StorageError):
    pass


class StorageConfigurationError(StorageError):
    pass


class StorageChecksumError(StorageError):
    """The bytes received don't have the hash they were announced with."""

    def __init__(self, *, expected: str, actual: str) -> None:
        super().__init__(f"sha256 mismatch: expected {expected}, got {actual}")


@dataclass(frozen=True)
class StoredObject:
    path: str
    size_bytes: int
    checksum_sha256: str


def _safe_filename(filename: str | None, fallback: str) -> str:
    candidate = Path(filename).name if filename else ""
    return candidate or fallback


def _rewind_if_possible(source: BinaryIO) -> None:
    if hasattr(source, "seek"):
        source.seek(0)


def _write_stream_and_hash(source: BinaryIO, destination: Path) -> tuple[int, str]:
    checksum = hashlib.sha256()
    size_bytes = 0

    with destination.open("wb") as output:
        while True:
            chunk = source.read(1024 * 1024)
            if not chunk:
                break
            checksum.update(chunk)
            size_bytes += len(chunk)
            output.write(chunk)

    return size_bytes, checksum.hexdigest()


def _hash_stream_to_tempfile(source: BinaryIO, *, directory: Path | None = None) -> tuple[Path, int, str]:
    checksum = hashlib.sha256()
    size_bytes = 0

    fd, temp_path = tempfile.mkstemp(prefix="stemhub-upload-", dir=directory)
    tmp = Path(temp_path)
    with os.fdopen(fd, "wb") as output:
        while True:
            chunk = source.read(1024 * 1024)
            if not chunk:
                break
            checksum.update(chunk)
            size_bytes += len(chunk)
            output.write(chunk)

    return tmp, size_bytes, checksum.hexdigest()


def _ensure_checksum(*, expected: str | None, actual: str) -> None:
    if expected is not None and actual != expected:
        raise StorageChecksumError(expected=expected, actual=actual)


def _delete_files_in_directory(directory: Path) -> bool:
    if not directory.is_dir():
        return False

    deleted = False
    for item in directory.iterdir():
        if item.is_file():
            item.unlink()
            deleted = True
    return deleted


class StorageService(ABC):
    @abstractmethod
    def store_project_preview(
        self,
        *,
        project_id: UUID,
        filename: str,
        source: BinaryIO,
    ) -> StoredObject:
        raise NotImplementedError

    @abstractmethod
    def has_project_preview(self, project_id: UUID) -> bool:
        raise NotImplementedError

    @abstractmethod
    def resolve_project_preview_path(self, project_id: UUID) -> Path:
        raise NotImplementedError

    @abstractmethod
    def delete_project_preview(self, project_id: UUID) -> bool:
        raise NotImplementedError

    # ── Content-addressed blob operations ──

    @abstractmethod
    def store_blob(
        self,
        *,
        project_id: UUID,
        source: BinaryIO,
        expected_sha256: str | None = None,
    ) -> StoredObject:
        """Store a blob and return its SHA-256, size, and storage_uri (StoredObject.path).

        With ``expected_sha256``, other bytes raise StorageChecksumError before
        anything is written: what is stored under their real hash isn't touched.
        """
        raise NotImplementedError

    @abstractmethod
    def resolve_blob_path(self, storage_uri: str) -> Path:
        raise NotImplementedError

    @abstractmethod
    def delete_blob(self, storage_uri: str) -> bool:
        raise NotImplementedError

    def get_blob_download_url(self, storage_uri: str, *, ttl_seconds: int = 900) -> str | None:
        """Return a URL the client can download the blob from directly.

        Only meaningful for storage backends that support presigned URLs
        (e.g. GCS). Local FS returns None; the caller should fall back to
        streaming via FileResponse.
        """
        return None


class GCSStorageService(StorageService):
    _GCS_SCHEME = "gcs://"

    def __init__(
        self,
        *,
        bucket_name: str,
        project: str | None = None,
        credentials_json: str | None = None,
    ) -> None:
        if not bucket_name:
            raise StorageConfigurationError("STEMHUB_GCS_BUCKET is required for STEMHUB_STORAGE_PROVIDER=gcs")

        if _gcs_storage is None:
            raise StorageConfigurationError("google-cloud-storage is required for STEMHUB_STORAGE_PROVIDER=gcs")

        self._bucket_name = bucket_name

        if credentials_json:
            try:
                credentials = json.loads(credentials_json)
                self._client = _gcs_storage.Client.from_service_account_info(
                    credentials,
                    project=project,
                )
            except (TypeError, ValueError, KeyError) as exc:
                raise StorageConfigurationError("Invalid STEMHUB_GCS_CREDENTIALS_JSON payload") from exc
        else:
            self._client = _gcs_storage.Client(project=project)

        self._bucket = self._client.bucket(bucket_name)

    def store_project_preview(
        self,
        *,
        project_id: UUID,
        filename: str,
        source: BinaryIO,
    ) -> StoredObject:
        safe_filename = _safe_filename(filename, "preview.wav")
        prefix = self._build_project_preview_prefix(project_id)
        object_path = f"{prefix}/{safe_filename}"

        for old_blob in self._client.list_blobs(self._bucket_name, prefix=f"{prefix}/"):
            old_blob.delete()

        _rewind_if_possible(source)
        tmp_path, size_bytes, checksum_sha256 = _hash_stream_to_tempfile(source)
        try:
            blob = self._bucket.blob(object_path)
            with tmp_path.open("rb") as upload_source:
                blob.upload_from_file(upload_source, size=size_bytes)
        finally:
            tmp_path.unlink(missing_ok=True)

        return StoredObject(
            path=self._to_reference_path(object_path),
            size_bytes=size_bytes,
            checksum_sha256=checksum_sha256,
        )

    def has_project_preview(self, project_id: UUID) -> bool:
        prefix = self._build_project_preview_prefix(project_id)
        return any(self._client.list_blobs(self._bucket_name, prefix=f"{prefix}/", max_results=1))

    def resolve_project_preview_path(self, project_id: UUID) -> Path:
        prefix = self._build_project_preview_prefix(project_id)
        blobs = list(self._client.list_blobs(self._bucket_name, prefix=f"{prefix}/"))
        if not blobs:
            raise StorageNotFoundError("Project preview not found")

        blobs.sort(key=lambda item: item.updated.timestamp() if item.updated else 0.0, reverse=True)
        blob = blobs[0]

        try:
            suffix = Path(blob.name).suffix or ".wav"
            temp_handle, temp_path = tempfile.mkstemp(prefix="stemhub-project-preview-", suffix=suffix)
            os.close(temp_handle)
            temp_file = Path(temp_path)
            blob.download_to_filename(str(temp_file))
            return temp_file
        except Exception as exc:
            if "temp_file" in locals() and temp_file.exists():
                temp_file.unlink()
            raise StorageNotFoundError(str(exc)) from exc

    def delete_project_preview(self, project_id: UUID) -> bool:
        prefix = self._build_project_preview_prefix(project_id)
        deleted = False
        for blob in self._client.list_blobs(self._bucket_name, prefix=f"{prefix}/"):
            blob.delete()
            deleted = True
        return deleted

    def store_blob(
        self,
        *,
        project_id: UUID,
        source: BinaryIO,
        expected_sha256: str | None = None,
    ) -> StoredObject:
        _rewind_if_possible(source)
        tmp_path, size_bytes, checksum_sha256 = _hash_stream_to_tempfile(source)
        try:
            _ensure_checksum(expected=expected_sha256, actual=checksum_sha256)
            blob_path = self._build_blob_path(project_id, checksum_sha256)
            gcs_blob = self._bucket.blob(blob_path)
            # No pre-check via exists(): the DB-level idempotency check in the
            # blobs router already gates duplicate uploads. Overwriting with
            # identical bytes is safe (content-addressed by SHA-256).
            with tmp_path.open("rb") as upload_source:
                gcs_blob.upload_from_file(upload_source, size=size_bytes)
        finally:
            tmp_path.unlink(missing_ok=True)

        return StoredObject(
            path=self._to_reference_path(blob_path),
            size_bytes=size_bytes,
            checksum_sha256=checksum_sha256,
        )

    def resolve_blob_path(self, storage_uri: str) -> Path:
        blob_path = self._to_blob_path(storage_uri)
        gcs_blob = self._bucket.blob(blob_path)

        temp_file: Path | None = None
        try:
            temp_handle, temp_path = tempfile.mkstemp(prefix="stemhub-blob-")
            os.close(temp_handle)
            temp_file = Path(temp_path)
            if not gcs_blob.exists():
                raise StorageNotFoundError("Stored file not found")
            gcs_blob.download_to_filename(str(temp_file))
            return temp_file
        except StorageNotFoundError:
            raise
        except Exception as exc:
            if temp_file is not None and temp_file.exists():
                temp_file.unlink()
            raise StorageNotFoundError(str(exc)) from exc

    def delete_blob(self, storage_uri: str) -> bool:
        blob_path = self._to_blob_path(storage_uri)
        gcs_blob = self._bucket.blob(blob_path)
        if not gcs_blob.exists():
            return False
        gcs_blob.delete()
        return True

    def get_blob_download_url(self, storage_uri: str, *, ttl_seconds: int = 900) -> str | None:
        from datetime import timedelta
        blob_path = self._to_blob_path(storage_uri)
        gcs_blob = self._bucket.blob(blob_path)
        return gcs_blob.generate_signed_url(
            expiration=timedelta(seconds=ttl_seconds),
            method="GET",
            version="v4",
        )

    def _build_blob_path(self, project_id: UUID, sha256: str) -> str:
        # Fan out by first 2 hex chars to keep any single "directory" small.
        return f"projects/{project_id}/blobs/{sha256[:2]}/{sha256}"

    def _build_project_preview_prefix(self, project_id: UUID) -> str:
        return f"projects/{project_id}/preview"

    def _to_reference_path(self, object_path: str) -> str:
        return f"{self._GCS_SCHEME}{self._bucket_name}/{object_path}"

    def _to_blob_path(self, storage_uri: str) -> str:
        reference_prefix = f"{self._GCS_SCHEME}{self._bucket_name}/"
        if storage_uri.startswith(reference_prefix):
            return storage_uri[len(reference_prefix):]
        return storage_uri


class LocalFilesystemStorageService(StorageService):
    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def store_project_preview(
        self,
        *,
        project_id: UUID,
        filename: str,
        source: BinaryIO,
    ) -> StoredObject:
        safe_filename = _safe_filename(filename, "preview.wav")
        relative_dir = Path("projects") / str(project_id) / "preview"
        preview_dir = self.root / relative_dir
        preview_dir.mkdir(parents=True, exist_ok=True)

        _delete_files_in_directory(preview_dir)

        destination = preview_dir / safe_filename
        _rewind_if_possible(source)
        size_bytes, checksum_sha256 = _write_stream_and_hash(source, destination)

        return StoredObject(
            path=(relative_dir / safe_filename).as_posix(),
            size_bytes=size_bytes,
            checksum_sha256=checksum_sha256,
        )

    def has_project_preview(self, project_id: UUID) -> bool:
        preview_dir = self.root / "projects" / str(project_id) / "preview"
        if not preview_dir.is_dir():
            return False
        return any(item.is_file() for item in preview_dir.iterdir())

    def resolve_project_preview_path(self, project_id: UUID) -> Path:
        preview_dir = self.root / "projects" / str(project_id) / "preview"
        if not preview_dir.is_dir():
            raise StorageNotFoundError("Project preview not found")

        files = [item for item in preview_dir.iterdir() if item.is_file()]
        if not files:
            raise StorageNotFoundError("Project preview not found")

        files.sort(key=lambda item: item.stat().st_mtime, reverse=True)
        return files[0]

    def delete_project_preview(self, project_id: UUID) -> bool:
        preview_dir = self.root / "projects" / str(project_id) / "preview"
        deleted = _delete_files_in_directory(preview_dir)

        try:
            preview_dir.rmdir()
        except OSError:
            pass

        return deleted

    def store_blob(
        self,
        *,
        project_id: UUID,
        source: BinaryIO,
        expected_sha256: str | None = None,
    ) -> StoredObject:
        _rewind_if_possible(source)
        # Stage on the storage filesystem so publishing also works on mounts.
        blob_dir = self.root / "projects" / str(project_id) / "blobs"
        blob_dir.mkdir(parents=True, exist_ok=True)
        tmp_path, size_bytes, checksum_sha256 = _hash_stream_to_tempfile(source, directory=blob_dir)
        try:
            _ensure_checksum(expected=expected_sha256, actual=checksum_sha256)
            relative_path = self._blob_relative_path(project_id, checksum_sha256)
            destination = self.root / relative_path
            destination.parent.mkdir(parents=True, exist_ok=True)
            if not destination.exists():
                tmp_path.rename(destination)
            else:
                tmp_path.unlink(missing_ok=True)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise

        return StoredObject(
            path=relative_path.as_posix(),
            size_bytes=size_bytes,
            checksum_sha256=checksum_sha256,
        )

    def resolve_blob_path(self, storage_uri: str) -> Path:
        candidate = (self.root / storage_uri).resolve()
        try:
            candidate.relative_to(self.root)
        except ValueError as exc:
            raise StorageNotFoundError("Stored file path is outside of the storage root") from exc

        if not candidate.is_file():
            raise StorageNotFoundError("Stored file not found")

        return candidate

    def delete_blob(self, storage_uri: str) -> bool:
        candidate = (self.root / storage_uri).resolve()
        try:
            candidate.relative_to(self.root)
        except ValueError:
            return False
        if not candidate.is_file():
            return False
        candidate.unlink()
        return True

    def _blob_relative_path(self, project_id: UUID, sha256: str) -> Path:
        return Path("projects") / str(project_id) / "blobs" / sha256[:2] / sha256


def _default_storage_root() -> Path:
    # Historical directory name, kept so blobs already stored there are still found.
    backend_root = Path(__file__).resolve().parents[2]
    return backend_root / "data" / "artifacts"


def _local_storage_root() -> Path:
    configured = os.getenv(STORAGE_ROOT_ENV, "").strip()
    if configured:
        return Path(configured)

    legacy = os.getenv(LEGACY_STORAGE_ROOT_ENV, "").strip()
    if legacy:
        _warn_that_the_legacy_root_env_is_deprecated()
        return Path(legacy)

    return _default_storage_root()


@functools.cache
def _warn_that_the_legacy_root_env_is_deprecated() -> None:
    # Once per process: get_storage_service runs on every request.
    logger.warning(
        "%s is deprecated and will stop being read; rename it to %s.",
        LEGACY_STORAGE_ROOT_ENV,
        STORAGE_ROOT_ENV,
    )


def get_storage_service() -> StorageService:
    provider = os.getenv("STEMHUB_STORAGE_PROVIDER", "localfs").strip().lower()

    if provider == "localfs":
        return LocalFilesystemStorageService(_local_storage_root())

    if provider == "gcs":
        return GCSStorageService(
            bucket_name=os.getenv("STEMHUB_GCS_BUCKET", "").strip(),
            project=os.getenv("STEMHUB_GCS_PROJECT")
            or os.getenv("GOOGLE_CLOUD_PROJECT"),
            credentials_json=os.getenv("STEMHUB_GCS_CREDENTIALS_JSON"),
        )

    raise StorageConfigurationError(f"Unsupported storage provider: {provider}")
