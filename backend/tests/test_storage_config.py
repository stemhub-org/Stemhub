"""Which store the environment sets up (stemhub/storage/config.py)."""
import logging
from pathlib import Path

import pytest

from stemhub.storage import DiskStore, StorageConfigurationError, config, get_storage_service, open_store


@pytest.fixture
def fresh_deprecation_warning():
    # The deprecated root variable is warned about once per process; start from scratch.
    config._warn_that_the_legacy_root_env_is_deprecated.cache_clear()
    yield
    config._warn_that_the_legacy_root_env_is_deprecated.cache_clear()


def test_get_storage_service_defaults_to_localfs(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("STEMHUB_STORAGE_PROVIDER", raising=False)
    monkeypatch.delenv("STEMHUB_ARTIFACTS_ROOT", raising=False)
    monkeypatch.setenv("STEMHUB_STORAGE_ROOT", str(tmp_path / "storage"))
    storage = get_storage_service()
    assert isinstance(storage.primary, DiskStore)
    assert storage.primary.root.name == "storage"


def test_get_storage_service_localfs_uses_configured_root(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "localfs")
    monkeypatch.delenv("STEMHUB_ARTIFACTS_ROOT", raising=False)
    monkeypatch.setenv("STEMHUB_STORAGE_ROOT", str(tmp_path / "custom-storage"))

    storage = get_storage_service()

    assert isinstance(storage.primary, DiskStore)
    assert storage.primary.root == (tmp_path / "custom-storage").resolve()


def test_get_storage_service_falls_back_to_the_deprecated_root_variable(tmp_path, monkeypatch, caplog, fresh_deprecation_warning) -> None:
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "localfs")
    monkeypatch.delenv("STEMHUB_STORAGE_ROOT", raising=False)
    monkeypatch.setenv("STEMHUB_ARTIFACTS_ROOT", str(tmp_path / "legacy-root"))

    with caplog.at_level(logging.WARNING, logger="stemhub.storage"):
        storage = get_storage_service()

    assert isinstance(storage.primary, DiskStore)
    assert storage.primary.root == (tmp_path / "legacy-root").resolve()
    assert any(
        "STEMHUB_ARTIFACTS_ROOT" in record.getMessage() and "STEMHUB_STORAGE_ROOT" in record.getMessage()
        for record in caplog.records
    )


def test_the_deprecated_root_variable_is_warned_about_once_per_process(tmp_path, monkeypatch, caplog, fresh_deprecation_warning) -> None:
    # get_storage_service runs on every request, so warning each time would flood the logs.
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "localfs")
    monkeypatch.delenv("STEMHUB_STORAGE_ROOT", raising=False)
    monkeypatch.setenv("STEMHUB_ARTIFACTS_ROOT", str(tmp_path / "legacy-root"))

    with caplog.at_level(logging.WARNING, logger="stemhub.storage"):
        first = get_storage_service()
        second = get_storage_service()

    assert first.primary.root == second.primary.root == (tmp_path / "legacy-root").resolve()
    deprecation_warnings = [
        record for record in caplog.records if "STEMHUB_ARTIFACTS_ROOT" in record.getMessage()
    ]
    assert len(deprecation_warnings) == 1


def test_get_storage_service_prefers_the_new_root_variable(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "localfs")
    monkeypatch.setenv("STEMHUB_STORAGE_ROOT", str(tmp_path / "new-root"))
    monkeypatch.setenv("STEMHUB_ARTIFACTS_ROOT", str(tmp_path / "legacy-root"))

    storage = get_storage_service()

    assert storage.primary.root == (tmp_path / "new-root").resolve()


def test_get_storage_service_keeps_the_default_directory_so_existing_blobs_are_found(monkeypatch) -> None:
    # Blobs already stored under the historical default must stay reachable.
    backend_root = Path(__file__).resolve().parents[1]
    monkeypatch.setattr(DiskStore, "__init__", _record_root_only)
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "localfs")
    monkeypatch.delenv("STEMHUB_STORAGE_ROOT", raising=False)
    monkeypatch.delenv("STEMHUB_ARTIFACTS_ROOT", raising=False)

    storage = get_storage_service()

    assert storage.primary.root == backend_root / "data" / "artifacts"


def _record_root_only(self, root: Path) -> None:
    # Skips the mkdir so the test never creates the real default directory.
    self.root = root


def test_get_storage_service_rejects_unknown_provider(monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "unknown")

    with pytest.raises(StorageConfigurationError, match="Unsupported storage provider"):
        get_storage_service()


def test_get_storage_service_raises_when_gcs_bucket_missing(monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "gcs")
    monkeypatch.setenv("STEMHUB_GCS_BUCKET", "")

    with pytest.raises(StorageConfigurationError, match="STEMHUB_GCS_BUCKET"):
        get_storage_service()


def test_get_storage_service_raises_when_the_s3_bucket_is_missing(monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_STORAGE_PROVIDER", "s3")
    monkeypatch.setenv("STEMHUB_S3_BUCKET", "")

    with pytest.raises(StorageConfigurationError, match="STEMHUB_S3_BUCKET"):
        get_storage_service()


def test_an_s3_store_reads_its_settings_once_per_configuration(monkeypatch) -> None:
    for name, value in {
        "STEMHUB_STORAGE_PROVIDER": " S3 ",
        "STEMHUB_S3_BUCKET": "files",
        "STEMHUB_S3_ENDPOINT": "https://account.r2.example",
        "STEMHUB_S3_ACCESS_KEY_ID": "id",
        "STEMHUB_S3_SECRET_ACCESS_KEY": "not-a-real-one",
    }.items():
        monkeypatch.setenv(name, value)

    storage = get_storage_service()

    assert storage.primary is open_store("s3")
    assert storage.primary.download_url("a/b", ttl_seconds=60).startswith("https://account.r2.example/files/a/b?")


def test_an_invalid_s3_endpoint_is_a_configuration_error(monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_S3_BUCKET", "files")
    monkeypatch.setenv("STEMHUB_S3_ENDPOINT", "not a url")

    with pytest.raises(StorageConfigurationError, match="Invalid S3"):
        open_store("s3")


def test_invalid_gcs_credentials_are_a_configuration_error(monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_GCS_BUCKET", "demo-bucket")
    monkeypatch.setenv("STEMHUB_GCS_CREDENTIALS_JSON", "{invalid-json")

    with pytest.raises(StorageConfigurationError, match="Invalid STEMHUB_GCS_CREDENTIALS_JSON"):
        open_store("gcs")
