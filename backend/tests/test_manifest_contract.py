"""The save format shared with the desktop app (backend/contracts/).

The app checks its own code against the same schema and examples, so both sides
accept and refuse the same manifests.
"""
import asyncio
import copy
import json

import pytest
from jsonschema import Draft202012Validator
from pydantic import TypeAdapter, ValidationError

from history_helpers import save, seed
from pg_helpers import database, requires_postgres
from stemhub.manifest_schemas import CONTRACT_PATH, MAX_V3_FILES, VersionManifest, VersionManifestV3, render_json_schema
from stemhub.manifests import blob_refs, blob_shas

_SCHEMA = Draft202012Validator(json.loads(CONTRACT_PATH.read_text(encoding="utf-8")))
_EXAMPLES = json.loads(CONTRACT_PATH.with_name("manifest-v3.examples.json").read_text(encoding="utf-8"))
_ANY_MANIFEST = TypeAdapter(VersionManifest)


def _example(name: str) -> dict:
    return copy.deepcopy(next(entry["manifest"] for entry in _EXAMPLES["valid"] if entry["name"] == name))


def test_the_committed_schema_is_up_to_date() -> None:
    assert CONTRACT_PATH.read_text(encoding="utf-8") == render_json_schema(), (
        "Regenerate it with: PYTHONPATH=backend/src python -m stemhub.manifest_schemas"
    )


@pytest.mark.parametrize("example", _EXAMPLES["valid"], ids=lambda example: example["name"])
def test_valid_examples_are_accepted_and_every_file_is_counted(example) -> None:
    manifest = example["manifest"]
    assert _SCHEMA.is_valid(manifest)
    stored = _ANY_MANIFEST.validate_python(manifest).model_dump(mode="json")
    assert blob_shas(stored) == {file["sha256"] for file in (*manifest["project_files"], *manifest["assets"])}


@pytest.mark.parametrize("example", _EXAMPLES["invalid"], ids=lambda example: example["name"])
def test_invalid_examples_are_refused(example) -> None:
    with pytest.raises(ValidationError):
        _ANY_MANIFEST.validate_python(example["manifest"])
    assert _SCHEMA.is_valid(example["manifest"]) != example["schema_refuses"]


def test_the_project_file_is_the_one_the_daw_opens() -> None:
    manifest = _example("one project file and a sample in its folder")
    manifest["project_files"].insert(0, {"sha256": "c" * 64, "size_bytes": 1, "path": "Backup.flp"})
    project_file, assets = blob_refs(manifest)
    assert (project_file.path, [asset.name for asset in assets]) == ("Night Drive.flp", ["kick"])

    project_file, assets = blob_refs(_example("a project that is a folder"))
    assert (project_file, len(assets)) == (None, 1)


def test_the_daw_is_spelled_as_usual_and_an_unknown_one_is_kept() -> None:
    manifest = _example("one project file and a sample in its folder")
    names = {}
    for sent in ("fl  studio", "Bitwig Studio"):
        names[sent] = VersionManifestV3.model_validate({**manifest, "daw": {"name": sent}}).source_daw
    assert names == {"fl  studio": "FL Studio", "Bitwig Studio": "Bitwig Studio"}


def test_the_file_limit_covers_project_files_and_assets_together() -> None:
    manifest = _example("one project file and a sample in its folder")
    file = manifest["assets"][0]
    manifest["assets"] = [{**file, "path": f"{number}.wav"} for number in range(MAX_V3_FILES - 1)]
    assert VersionManifestV3.model_validate(manifest)
    manifest["assets"].append({**file, "path": "one more.wav"})
    with pytest.raises(ValidationError, match="at most"):
        VersionManifestV3.model_validate(manifest)


@requires_postgres
def test_a_v3_save_is_stored_and_its_files_counted() -> None:
    async def scenario():
        async with database() as (_, sessions):
            site = await seed(sessions)
            manifest = _example("one project file and a sample in its folder")
            manifest["project_files"][0]["sha256"] = manifest["assets"][0]["sha256"]  # the one stored file
            version = await save(sessions, site.owner, site.main, manifest=manifest)
            assert (version.manifest_version, version.manifest_json) == (3, manifest)
            assert (version.source_daw, version.source_project_filename) == ("FL Studio", "Night Drive.flp")
    asyncio.run(scenario())
