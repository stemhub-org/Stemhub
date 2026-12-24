"""The stores a test can run on without any account: disk, an in-memory S3
(moto) and an in-memory stand-in for the Google client."""
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

import boto3
from google.api_core.exceptions import NotFound, ServiceUnavailable
from moto import mock_aws

from stemhub.storage import DiskStore
from stemhub.storage.gcs_store import GCSStore
from stemhub.storage.s3_store import S3Store

STORE_NAMES = ("localfs", "gcs", "s3")


class _FakeGcsBlob:
    def __init__(self, bucket: "FakeGcsBucket", name: str) -> None:
        self._bucket, self.name = bucket, name

    def upload_from_filename(self, path: str) -> None:
        self._bucket.check_available()
        self._bucket.files[self.name] = Path(path).read_bytes()

    def download_to_filename(self, path: str) -> None:
        self._bucket.check_available()
        if self.name not in self._bucket.files:
            raise NotFound(self.name)
        Path(path).write_bytes(self._bucket.files[self.name])

    def delete(self) -> None:
        self._bucket.check_available()
        if self._bucket.files.pop(self.name, None) is None:
            raise NotFound(self.name)

    def generate_signed_url(self, *, expiration, method, version) -> str:
        return f"https://storage.example/{self.name}?{method}&{version}&expires={int(expiration.total_seconds())}"


class FakeGcsBucket:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.available = True

    def check_available(self) -> None:
        if not self.available:
            raise ServiceUnavailable("try again later")

    def blob(self, name: str) -> _FakeGcsBlob:
        return _FakeGcsBlob(self, name)

    def list_blobs(self, *, prefix: str) -> list[_FakeGcsBlob]:
        self.check_available()
        return [self.blob(name) for name in sorted(self.files) if name.startswith(prefix)]


@contextmanager
def opened_store(name: str, tmp_path: Path):
    if name == "localfs":
        yield DiskStore(tmp_path / "disk")
    elif name == "gcs":
        with patch("stemhub.storage.gcs_store.gcs.Client") as client:
            client.return_value.bucket.return_value = FakeGcsBucket()
            yield GCSStore(bucket="files")
    else:
        with mock_aws():
            boto3.client("s3", region_name="us-east-1").create_bucket(Bucket="files")
            yield S3Store(bucket="files", access_key_id="id", secret_access_key="not-a-real-one", region="us-east-1")
