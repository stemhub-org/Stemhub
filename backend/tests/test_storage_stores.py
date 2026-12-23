"""What every store must do, whatever the provider. A new one is added to
storage_helpers.STORE_NAMES and has to pass these tests as they are."""
from pathlib import Path

import pytest
from botocore.exceptions import EndpointConnectionError

from stemhub.storage import DiskStore, StorageError, StorageNotFoundError
from storage_helpers import STORE_NAMES, opened_store


@pytest.fixture(params=STORE_NAMES)
def store(request, tmp_path):
    with opened_store(request.param, tmp_path) as opened:
        assert opened.name == request.param
        yield opened


def _put(store, key: str, content: bytes, tmp_path: Path) -> None:
    source = tmp_path / "source"
    source.write_bytes(content)
    store.put(key, source)


def _read(store, key: str) -> bytes:
    with store.fetch(key) as path:
        return path.read_bytes()


def test_a_stored_file_is_read_back_identical(store, tmp_path):
    content = bytes(range(256)) * 50
    _put(store, "projects/p/blobs/ab/abc", content, tmp_path)
    assert _read(store, "projects/p/blobs/ab/abc") == content


def test_storing_under_the_same_key_replaces_the_file(store, tmp_path):
    _put(store, "a/b", b"old", tmp_path)
    _put(store, "a/b", b"new", tmp_path)
    assert _read(store, "a/b") == b"new"
    assert list(store.list("a/")) == ["a/b"]


def test_a_missing_file_is_reported_and_leaves_nothing_behind(store, tmp_path, monkeypatch):
    downloads = tmp_path / "downloads"
    downloads.mkdir()
    monkeypatch.setattr("tempfile.tempdir", str(downloads))
    with pytest.raises(StorageNotFoundError):
        store.fetch("no/such/file")
    assert list(downloads.iterdir()) == []


def test_a_fetched_copy_is_removed_after_use_but_never_the_stored_file(store, tmp_path):
    _put(store, "a/song.wav", b"audio", tmp_path)
    with store.fetch("a/song.wav") as path:
        assert path.suffix == ".wav"
    assert path.exists() == isinstance(store, DiskStore)
    assert _read(store, "a/song.wav") == b"audio"


def test_deleting_removes_the_file_and_can_be_repeated(store, tmp_path):
    _put(store, "a/b", b"x", tmp_path)
    store.delete("a/b")
    store.delete("a/b")
    with pytest.raises(StorageNotFoundError):
        store.fetch("a/b")


def test_listing_only_gives_the_keys_with_the_prefix(store, tmp_path):
    for key in ("p/1/preview/a.wav", "p/1/blobs/b", "p/10/preview/c.wav"):
        _put(store, key, b"x", tmp_path)
    assert list(store.list("p/1/preview/")) == ["p/1/preview/a.wav"]
    assert sorted(store.list("p/1")) == ["p/1/blobs/b", "p/1/preview/a.wav", "p/10/preview/c.wav"]
    assert list(store.list("p/2/")) == []


def test_only_remote_stores_give_temporary_links(store, tmp_path):
    _put(store, "a/b", b"x", tmp_path)
    url = store.download_url("a/b", ttl_seconds=900)
    if isinstance(store, DiskStore):
        assert url is None
    else:
        assert url.startswith("https://") and "a/b" in url and "900" in url


@pytest.mark.parametrize("use", [
    lambda store, tmp_path: _put(store, "a/b", b"x", tmp_path),
    lambda store, tmp_path: store.fetch("a/b"),
    lambda store, tmp_path: store.delete("a/b"),
    lambda store, tmp_path: list(store.list("a/")),
], ids=["put", "fetch", "delete", "list"])
@pytest.mark.parametrize("name", ["gcs", "s3"])
def test_a_provider_that_is_down_is_a_storage_error_not_a_missing_file(name, use, tmp_path, monkeypatch):
    with opened_store(name, tmp_path) as store:
        if name == "gcs":
            store._bucket.available = False
        else:
            def unreachable(*args, **kwargs):
                raise EndpointConnectionError(endpoint_url="https://files.example")
            monkeypatch.setattr(store._client, "_make_api_call", unreachable)
        with pytest.raises(StorageError) as failure:
            use(store, tmp_path)
        assert not isinstance(failure.value, StorageNotFoundError)


@pytest.mark.parametrize("key", ["../outside.flp", "a/../../outside.flp", "/etc/hosts"])
def test_the_disk_store_never_leaves_its_folder(key, tmp_path):
    store = DiskStore(tmp_path / "disk")
    (tmp_path / "outside.flp").write_bytes(b"private")
    for use in (store.fetch, store.delete, lambda key: _put(store, key, b"x", tmp_path)):
        with pytest.raises(StorageNotFoundError):
            use(key)
    assert (tmp_path / "outside.flp").read_bytes() == b"private"


def test_the_disk_store_leaves_no_partial_file_when_storing_fails(tmp_path, monkeypatch):
    store = DiskStore(tmp_path / "disk")

    def disk_full(self, target):
        raise OSError("No space left on device")

    monkeypatch.setattr(Path, "replace", disk_full)
    with pytest.raises(StorageError, match="No space left"):
        _put(store, "a/b", b"x", tmp_path)
    assert [path for path in store.root.rglob("*") if path.is_file()] == []
