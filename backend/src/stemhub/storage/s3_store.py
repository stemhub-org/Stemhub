"""Any provider that speaks the S3 protocol: Cloudflare R2, Amazon S3, MinIO…"""
from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import boto3
from boto3.exceptions import Boto3Error
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from .errors import StorageConfigurationError, StorageNotFoundError
from .object_store import FetchedFile, ObjectStore, download_to_temp, storage_errors

_ERRORS = (Boto3Error, BotoCoreError, ClientError)
_NOT_FOUND_CODES = {"404", "NoSuchKey", "NotFound"}


class S3Store(ObjectStore):
    name = "s3"

    def __init__(
        self,
        *,
        bucket: str,
        endpoint_url: str | None = None,
        access_key_id: str | None = None,
        secret_access_key: str | None = None,
        region: str = "auto",
    ) -> None:
        if not bucket:
            raise StorageConfigurationError("STEMHUB_S3_BUCKET is required to use an S3-compatible storage")
        self._bucket = bucket
        try:
            self._client = boto3.client(
                "s3",
                endpoint_url=endpoint_url,
                aws_access_key_id=access_key_id,
                aws_secret_access_key=secret_access_key,
                region_name=region,
                config=Config(
                    signature_version="s3v4",
                    # The checksums boto3 adds by default are refused by some
                    # other providers than Amazon.
                    request_checksum_calculation="when_required",
                    response_checksum_validation="when_required",
                ),
            )
        except (BotoCoreError, ValueError) as exc:
            raise StorageConfigurationError(f"Invalid S3 storage settings: {exc}") from exc

    def put(self, key: str, source: Path) -> None:
        with storage_errors(self, _ERRORS):
            self._client.upload_file(str(source), self._bucket, key)

    def fetch(self, key: str) -> FetchedFile:
        with storage_errors(self, _ERRORS):
            try:
                return download_to_temp(key, lambda path: self._client.download_file(self._bucket, key, path))
            except ClientError as exc:
                if exc.response.get("Error", {}).get("Code") in _NOT_FOUND_CODES:
                    raise StorageNotFoundError("Stored file not found") from exc
                raise

    def delete(self, key: str) -> None:
        with storage_errors(self, _ERRORS):
            self._client.delete_object(Bucket=self._bucket, Key=key)

    def list(self, prefix: str) -> Iterator[str]:
        with storage_errors(self, _ERRORS):
            pages = self._client.get_paginator("list_objects_v2").paginate(Bucket=self._bucket, Prefix=prefix)
            for page in pages:
                for item in page.get("Contents", ()):
                    yield item["Key"]

    def download_url(self, key: str, *, ttl_seconds: int) -> str | None:
        with storage_errors(self, _ERRORS):
            return self._client.generate_presigned_url(
                "get_object", Params={"Bucket": self._bucket, "Key": key}, ExpiresIn=ttl_seconds
            )
