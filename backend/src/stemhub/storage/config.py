"""Which stores the environment sets up. The only place that knows them all."""
from __future__ import annotations

import functools
import logging
import os
from pathlib import Path

from .disk_store import DiskStore
from .errors import StorageConfigurationError
from .object_store import ObjectStore
from .service import StorageService

logger = logging.getLogger(__name__)

STORAGE_PROVIDER_ENV = "STEMHUB_STORAGE_PROVIDER"
STORAGE_ROOT_ENV = "STEMHUB_STORAGE_ROOT"
# Deprecated name of STORAGE_ROOT_ENV, still read as a fallback.
LEGACY_STORAGE_ROOT_ENV = "STEMHUB_ARTIFACTS_ROOT"


def get_storage_service() -> StorageService:
    return StorageService(open_store(_setting(STORAGE_PROVIDER_ENV) or DiskStore.name), open_store)


def open_store(name: str) -> ObjectStore:
    """The store of that name, as the environment sets it up."""
    # Each provider's library is loaded only if it is used.
    if name == DiskStore.name:
        return DiskStore(_local_storage_root())
    if name == "gcs":
        return _gcs_store(
            bucket=_setting("STEMHUB_GCS_BUCKET"),
            project=_setting("STEMHUB_GCS_PROJECT") or _setting("GOOGLE_CLOUD_PROJECT") or None,
            credentials_json=_setting("STEMHUB_GCS_CREDENTIALS_JSON") or None,
        )
    if name == "s3":
        return _s3_store(
            bucket=_setting("STEMHUB_S3_BUCKET"),
            endpoint_url=_setting("STEMHUB_S3_ENDPOINT") or None,
            access_key_id=_setting("STEMHUB_S3_ACCESS_KEY_ID") or None,
            secret_access_key=_setting("STEMHUB_S3_SECRET_ACCESS_KEY") or None,
            region=_setting("STEMHUB_S3_REGION") or "auto",
        )
    raise StorageConfigurationError(f"Unsupported storage provider: {name}")


# Kept between requests: opening a client reads its credentials and connects again.
@functools.lru_cache(maxsize=4)
def _gcs_store(**settings) -> ObjectStore:
    from .gcs_store import GCSStore

    return GCSStore(**settings)


@functools.lru_cache(maxsize=4)
def _s3_store(**settings) -> ObjectStore:
    from .s3_store import S3Store

    return S3Store(**settings)


def _setting(name: str) -> str:
    value = os.getenv(name, "").strip()
    return value.lower() if name == STORAGE_PROVIDER_ENV else value


def _default_storage_root() -> Path:
    # Historical directory name, kept so blobs already stored there are still found.
    backend_root = Path(__file__).resolve().parents[3]
    return backend_root / "data" / "artifacts"


def _local_storage_root() -> Path:
    configured = _setting(STORAGE_ROOT_ENV)
    if configured:
        return Path(configured)

    legacy = _setting(LEGACY_STORAGE_ROOT_ENV)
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
