"""What StemHub needs from a place that keeps files.

A store maps keys (``projects/<id>/blobs/ab/abc…``) to bytes and knows nothing
of projects or versions. Supporting a new provider means writing one of these;
nothing outside this package names a provider.
"""
from __future__ import annotations

import os
import tempfile
from abc import ABC, abstractmethod
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from .errors import StorageError


@dataclass(frozen=True)
class FetchedFile:
    """A stored file readable on this machine. ``with`` gives its path, then
    removes it if it is a copy downloaded for the occasion."""

    path: Path
    is_copy: bool

    def discard(self) -> None:
        if self.is_copy:
            self.path.unlink(missing_ok=True)

    def __enter__(self) -> Path:
        return self.path

    def __exit__(self, *_) -> None:
        self.discard()


class ObjectStore(ABC):
    # Written in every location this store holds: never change it.
    name: str

    @abstractmethod
    def put(self, key: str, source: Path) -> None:
        """Store the file under the key, replacing what was there. All or
        nothing. May move ``source`` rather than copy it."""

    @abstractmethod
    def fetch(self, key: str) -> FetchedFile:
        """StorageNotFoundError if there is no such file; StorageError if the
        store could not answer."""

    @abstractmethod
    def delete(self, key: str) -> None:
        """Deleting a file that isn't there is not an error."""

    @abstractmethod
    def list(self, prefix: str) -> Iterator[str]:
        """The keys starting with the prefix."""

    def download_url(self, key: str, *, ttl_seconds: int) -> str | None:
        """A temporary link to download the file straight from the store, or
        None if this store has none and the API must send the bytes."""
        return None


def download_to_temp(key: str, download: Callable[[str], object]) -> FetchedFile:
    """``download`` writes to the path it is given; nothing is left if it fails."""
    # The suffix tells the audio type of a preview.
    handle, name = tempfile.mkstemp(prefix="stemhub-download-", suffix=Path(key).suffix)
    os.close(handle)
    fetched = FetchedFile(Path(name), is_copy=True)
    try:
        download(name)
    except BaseException:
        fetched.discard()
        raise
    return fetched


@contextmanager
def storage_errors(store: ObjectStore, provider_error: type[Exception] | tuple[type[Exception], ...]):
    """Turn a provider's own errors into StorageError, so callers never import its library."""
    try:
        yield
    except provider_error as exc:
        raise StorageError(f"{store.name}: {exc}") from exc
