"""StemHub's files on top of the stores (stemhub/storage/service.py)."""
import hashlib
import io
import tempfile
import uuid
from pathlib import Path

import pytest

from stemhub.storage import (
    DiskStore,
    Location,
    StorageChecksumError,
    StorageConfigurationError,
    StorageNotFoundError,
    StorageService,
)
from storage_helpers import STORE_NAMES, opened_store

PROJECT_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")


@pytest.fixture(params=STORE_NAMES)
def storage(request, tmp_path):
    with opened_store(request.param, tmp_path) as store:
        yield StorageService(store)


def _read(file) -> bytes:
    with file as path:
        return path.read_bytes()


@pytest.mark.parametrize("storage_uri, expected", [
    ("s3:projects/p/blobs/ab/abc", Location("s3", "projects/p/blobs/ab/abc")),
    ("localfs:projects/p/blobs/ab/abc", Location("localfs", "projects/p/blobs/ab/abc")),
    # As stored before locations named their store.
    ("gcs://some-bucket/projects/p/blobs/ab/abc", Location("gcs", "projects/p/blobs/ab/abc")),
    ("projects/p/blobs/ab/abc", Location("localfs", "projects/p/blobs/ab/abc")),
])
def test_a_location_says_which_store_holds_the_file(storage_uri, expected):
    assert Location.parse(storage_uri) == expected
    assert Location.parse(str(expected)) == expected


def test_a_blob_is_stored_under_its_hash_with_no_trace_of_the_provider_in_its_key(storage):
    payload = b"demo blob payload"
    sha256 = hashlib.sha256(payload).hexdigest()

    stored = storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(payload))

    assert stored.path == f"{storage.primary.name}:projects/{PROJECT_ID}/blobs/{sha256[:2]}/{sha256}"
    assert (stored.size_bytes, stored.checksum_sha256) == (len(payload), sha256)
    assert _read(storage.fetch_blob(stored.path)) == payload
    # A retry gives the same blob.
    assert storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(payload)) == stored

    storage.delete_blob(stored.path)
    with pytest.raises(StorageNotFoundError):
        storage.fetch_blob(stored.path)


def test_bytes_that_are_not_the_announced_ones_are_not_stored(storage):
    with pytest.raises(StorageChecksumError):
        storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(b"other"), expected_sha256="0" * 64)
    assert list(storage.primary.list("")) == []


def test_no_temporary_file_remains_after_storing(storage, tmp_path, monkeypatch):
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    monkeypatch.setattr("tempfile.tempdir", str(uploads))
    storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(b"x"))
    with pytest.raises(StorageChecksumError):
        storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(b"x"), expected_sha256="0" * 64)
    assert list(uploads.iterdir()) == []


def test_files_of_the_former_provider_stay_readable_after_a_change(tmp_path):
    former = DiskStore(tmp_path / "former")
    kept = StorageService(former).store_blob(project_id=PROJECT_ID, source=io.BytesIO(b"before"))
    with opened_store("s3", tmp_path) as store:
        storage = StorageService(store, {"localfs": former}.__getitem__)
        new = storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(b"after"))

        assert new.path.startswith("s3:")
        assert _read(storage.fetch_blob(kept.path)) == b"before"
        assert _read(storage.fetch_blob(kept.path.removeprefix("localfs:"))) == b"before"
        assert storage.blob_download_url(kept.path) is None
        assert storage.blob_download_url(new.path).startswith("https://")
        storage.delete_blob(kept.path)
        assert list(former.list("")) == []


def test_a_file_in_a_store_that_is_not_set_up_is_a_configuration_error(tmp_path):
    with pytest.raises(StorageConfigurationError, match="gcs"):
        StorageService(DiskStore(tmp_path)).fetch_blob("gcs:projects/p/blobs/ab/abc")


def test_a_project_has_one_preview_which_a_new_one_replaces(storage):
    other_project = uuid.uuid4()
    assert not storage.has_project_preview(PROJECT_ID)
    with pytest.raises(StorageNotFoundError):
        storage.fetch_project_preview(PROJECT_ID)

    for filename, content in (("first.wav", b"1"), ("second.mp3", b"2"), ("second.mp3", b"3")):
        storage.store_project_preview(project_id=PROJECT_ID, filename=filename, source=io.BytesIO(content))
    storage.store_project_preview(project_id=other_project, filename="other.wav", source=io.BytesIO(b"o"))

    with storage.fetch_project_preview(PROJECT_ID) as path:
        assert (path.suffix, path.read_bytes()) == (".mp3", b"3")
    assert len(list(storage.primary.list(f"projects/{PROJECT_ID}/"))) == 1

    storage.delete_project_preview(PROJECT_ID)
    assert not storage.has_project_preview(PROJECT_ID)
    assert storage.has_project_preview(other_project)


def test_a_preview_filename_cannot_choose_its_folder(storage):
    storage.store_project_preview(project_id=PROJECT_ID, filename="../../evil.wav", source=io.BytesIO(b"x"))
    assert list(storage.primary.list("")) == [f"projects/{PROJECT_ID}/preview/evil.wav"]


def test_blob_upload_when_storage_and_temporary_files_are_on_different_disks() -> None:
    mounted_tmp = Path("/dev/shm")
    if not mounted_tmp.is_dir() or mounted_tmp.stat().st_dev == Path(tempfile.gettempdir()).stat().st_dev:
        pytest.skip("Requires a second writable filesystem, such as Linux /dev/shm")

    with tempfile.TemporaryDirectory(prefix="stemhub-storage-", dir=mounted_tmp) as root:
        storage = StorageService(DiskStore(Path(root)))
        payload = b"FLP upload across a mounted storage boundary"
        stored = storage.store_blob(project_id=PROJECT_ID, source=io.BytesIO(payload))
        assert _read(storage.fetch_blob(stored.path)) == payload
        assert len([path for path in Path(root).rglob("*") if path.is_file()]) == 1
