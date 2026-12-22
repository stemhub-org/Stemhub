from __future__ import annotations

import shutil
import uuid
from collections.abc import Iterator
from pathlib import Path

from .errors import StorageNotFoundError
from .object_store import FetchedFile, ObjectStore, storage_errors

_PARTIAL_PREFIX = ".partial-"


class DiskStore(ObjectStore):
    name = "localfs"

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def put(self, key: str, source: Path) -> None:
        destination = self._path(key)
        # Next to the destination, so the last step is a rename even when the
        # storage is another disk than the temporary files.
        partial = destination.with_name(f"{_PARTIAL_PREFIX}{uuid.uuid4().hex}")
        with storage_errors(self, OSError):
            destination.parent.mkdir(parents=True, exist_ok=True)
            try:
                shutil.move(source, partial)
                partial.replace(destination)
            finally:
                partial.unlink(missing_ok=True)

    def fetch(self, key: str) -> FetchedFile:
        path = self._path(key)
        if not path.is_file():
            raise StorageNotFoundError("Stored file not found")
        return FetchedFile(path, is_copy=False)

    def delete(self, key: str) -> None:
        with storage_errors(self, OSError):
            self._path(key).unlink(missing_ok=True)

    def list(self, prefix: str) -> Iterator[str]:
        # Only the folder part can be walked; the rest of the prefix is compared.
        folder = self._path(prefix.rpartition("/")[0])
        for path in sorted(folder.rglob("*")) if folder.is_dir() else ():
            key = path.relative_to(self.root).as_posix()
            if path.is_file() and key.startswith(prefix) and not path.name.startswith(_PARTIAL_PREFIX):
                yield key

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if not path.is_relative_to(self.root):
            raise StorageNotFoundError("Stored file path is outside of the storage root")
        return path
