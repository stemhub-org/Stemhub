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
