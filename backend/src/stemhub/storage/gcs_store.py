"""Google Cloud Storage."""
from __future__ import annotations

import json
from collections.abc import Iterator
from datetime import timedelta
from pathlib import Path

from google.api_core.exceptions import GoogleAPIError, NotFound
from google.auth.exceptions import GoogleAuthError
from google.cloud import storage as gcs
from google.resumable_media import DataCorruption
from requests.exceptions import RequestException

from .errors import StorageConfigurationError, StorageNotFoundError
from .object_store import FetchedFile, ObjectStore, download_to_temp, storage_errors

_ERRORS = (GoogleAPIError, GoogleAuthError, DataCorruption, RequestException)


class GCSStore(ObjectStore):
    name = "gcs"

    def __init__(self, *, bucket: str, project: str | None = None, credentials_json: str | None = None) -> None:
        if not bucket:
            raise StorageConfigurationError("STEMHUB_GCS_BUCKET is required to use Google Cloud Storage")
        if credentials_json:
            try:
                client = gcs.Client.from_service_account_info(json.loads(credentials_json), project=project)
            except (TypeError, ValueError, KeyError) as exc:
                raise StorageConfigurationError("Invalid STEMHUB_GCS_CREDENTIALS_JSON payload") from exc
        else:
            client = gcs.Client(project=project)
        self._bucket = client.bucket(bucket)

    def put(self, key: str, source: Path) -> None:
        with storage_errors(self, _ERRORS):
            self._bucket.blob(key).upload_from_filename(str(source))

    def fetch(self, key: str) -> FetchedFile:
        with storage_errors(self, _ERRORS):
            try:
                return download_to_temp(key, self._bucket.blob(key).download_to_filename)
            except NotFound as exc:
                raise StorageNotFoundError("Stored file not found") from exc

    def delete(self, key: str) -> None:
        with storage_errors(self, _ERRORS):
            try:
                self._bucket.blob(key).delete()
            except NotFound:
                pass

    def list(self, prefix: str) -> Iterator[str]:
        with storage_errors(self, _ERRORS):
            for blob in self._bucket.list_blobs(prefix=prefix):
                yield blob.name

    def download_url(self, key: str, *, ttl_seconds: int) -> str | None:
        with storage_errors(self, _ERRORS):
            return self._bucket.blob(key).generate_signed_url(
                expiration=timedelta(seconds=ttl_seconds), method="GET", version="v4"
            )
