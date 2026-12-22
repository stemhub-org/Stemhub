"""The version manifests clients send: which files a version is made of.

See docs/content-addressed-storage.md. Every file is named by its SHA-256 and
must already be in the project's blob table. The desktop app writes v3, the
StemHub plugin v2, and older plugins v1.

v3 is the contract between the desktop app and the backend, for any DAW. Its
JSON Schema (backend/contracts/) is generated from these models with
``python -m stemhub.manifest_schemas``, for the app to use. Stored manifests are
read back through stemhub.manifests, never through these models.
"""
import json
import unicodedata
from pathlib import Path
from typing import Annotated, Any, Literal, Optional, Union

from pydantic import AfterValidator, BaseModel, ConfigDict, Discriminator, Field, Tag, field_validator, model_validator
from pydantic_core import PydanticCustomError

_SHA256_HEX_RE = "^[0-9a-f]{64}$"
MAX_MANIFEST_ASSETS = 500
MAX_MANIFEST_PATH_LENGTH = 255

# The DAWs a version can come from, spelled as stored and shown.
SUPPORTED_SOURCE_DAWS = ("FL Studio", "Ableton Live")
_SOURCE_DAW_BY_KEY = {name.casefold(): name for name in SUPPORTED_SOURCE_DAWS}


def normalize_source_daw(value: Optional[str]) -> Optional[str]:
    """Map a DAW name to its supported spelling, ignoring case and extra spaces.

    Blank means unknown (None). Applied on write only: stored rows are never rewritten.
    """
    if value is None:
        return None
    key = " ".join(value.split()).casefold()
    if not key:
        return None
    if key not in _SOURCE_DAW_BY_KEY:
        raise ValueError(f"source_daw must be one of: {', '.join(SUPPORTED_SOURCE_DAWS)}")
    return _SOURCE_DAW_BY_KEY[key]


class _VersionManifestBase(BaseModel):
    source_daw: Optional[str] = Field(default=None, max_length=50)
    source_project_filename: Optional[str] = Field(default=None, max_length=255)

    @field_validator("source_daw")
    @classmethod
    def _supported_source_daw(cls, value: Optional[str]) -> Optional[str]:
        return normalize_source_daw(value)


def _reject_other_asset_list(data: Any, *, manifest_version: int, asset_list: str, other_asset_list: str) -> Any:
    # Other unknown keys are dropped, but a dropped asset list would let its files
    # skip the existence check and ref counting, so it is refused instead.
    if isinstance(data, dict) and other_asset_list in data:
        raise ValueError(
            f"A v{manifest_version} manifest lists its assets under "
            f"'{asset_list}', not '{other_asset_list}'."
        )
    return data


class ManifestFileRefV1(BaseModel):
    """Legacy v1 file entry: the path is under ``filename``."""

    sha256: str = Field(pattern=_SHA256_HEX_RE)
    size_bytes: int = Field(ge=0)
    filename: str = Field(min_length=1, max_length=MAX_MANIFEST_PATH_LENGTH)


class ManifestAssetV1(ManifestFileRefV1):
    """Legacy v1 asset entry, listed under ``tracks``. bpm/key/duration were never filled."""

    name: str = Field(min_length=1, max_length=255)
    bpm: Optional[int] = Field(default=None, ge=1, le=1000)
    key: Optional[str] = Field(default=None, max_length=10)
    duration_seconds: Optional[int] = Field(default=None, ge=0)


class VersionManifestV1(_VersionManifestBase):
    """Legacy manifest, still accepted from plugins built before v2."""

    manifest_version: Literal[1] = 1
    project_file: ManifestFileRefV1
    tracks: list[ManifestAssetV1] = Field(default_factory=list, max_length=MAX_MANIFEST_ASSETS)

    @model_validator(mode="before")
    @classmethod
    def _no_v2_asset_list(cls, data: Any) -> Any:
        return _reject_other_asset_list(data, manifest_version=1, asset_list="tracks", other_asset_list="assets")


class ManifestFileRef(BaseModel):
    """A v2 file entry: the project file or one asset, by path in the project folder."""

    sha256: str = Field(pattern=_SHA256_HEX_RE)
    size_bytes: int = Field(ge=0)
    path: str = Field(min_length=1, max_length=MAX_MANIFEST_PATH_LENGTH)


class VersionManifestV2(_VersionManifestBase):
    manifest_version: Literal[2] = 2
    project_file: ManifestFileRef
    assets: list[ManifestFileRef] = Field(default_factory=list, max_length=MAX_MANIFEST_ASSETS)

    @model_validator(mode="before")
    @classmethod
    def _no_v1_asset_list(cls, data: Any) -> Any:
        return _reject_other_asset_list(data, manifest_version=2, asset_list="assets", other_asset_list="tracks")

# ── v3 ──

MAX_V3_FILES = 1000  # project files and assets together
MAX_V3_REFERENCES = 2000
_TEXT = r"[^\x00-\x1f\x7f]"
_NAME_CHAR = r"[^/\\:\x00-\x1f\x7f]"
# Read by JavaScript too, which refuses needless escapes such as \" in a pattern.
_SEGMENT = r'[^/\\:<>"|?*\x00-\x1f\x7f]*[^/\\:<>"|?*\x00-\x1f\x7f. ]'
# Relative, "/"-separated, and every segment means the same on macOS and
# Windows: no "..", drive letter, trailing dot or space (which Windows drops), nor
# a character Windows refuses. The app renames such files when it collects them.
_PATH_RE = rf"^{_SEGMENT}(/{_SEGMENT})*$"
_RESERVED_WINDOWS_NAMES = frozenset(
    {"con", "prn", "aux", "nul", "conin$", "conout$"}
    | {f"{port}{number}" for port in ("com", "lpt") for number in "0123456789\u00b9\u00b2\u00b3"}
)


def _no_reserved_windows_name(path: str) -> str:
    # Windows opens a device for these names, whatever their extension.
    if any(segment.split(".", 1)[0].rstrip().lower() in _RESERVED_WINDOWS_NAMES for segment in path.split("/")):
        raise PydanticCustomError("reserved_name", "A path contains a name reserved by Windows")
    return path


ManifestPath = Annotated[
    str,
    Field(min_length=1, max_length=MAX_MANIFEST_PATH_LENGTH, pattern=_PATH_RE),
    AfterValidator(_no_reserved_windows_name),
]


class _V3Model(BaseModel):
    # An unknown field is refused, not dropped: it could be naming files that
    # would then be erased as unused.
    model_config = ConfigDict(extra="forbid")


class ManifestDaw(_V3Model):
    """The DAW the project was saved with."""

    name: str = Field(min_length=1, max_length=50, pattern=rf"^{_TEXT}+$", description='Such as "FL Studio".')
    version: Optional[str] = Field(
        default=None, min_length=1, max_length=50, pattern=rf"^{_TEXT}+$", description="As the DAW writes it, if known."
    )

    @field_validator("name")
    @classmethod
    def _usual_spelling(cls, value: str) -> str:
        # A DAW unknown here is kept as it is: supporting one starts in the app.
        name = " ".join(value.split())
        if not name:
            raise PydanticCustomError("blank_daw", "The DAW's name is blank")
        return _SOURCE_DAW_BY_KEY.get(name.casefold(), name)


class ManifestFile(_V3Model):
    sha256: str = Field(pattern=_SHA256_HEX_RE)
    size_bytes: int = Field(ge=0)
    path: ManifestPath


class ManifestReference(_V3Model):
    """A file the project uses, and where this version keeps it. What the
    project itself says (often a full path on someone's disk) is left out."""

    id: str = Field(
        pattern=r"^[A-Za-z0-9_-]{1,32}$",
        description="Which reference of the project this is. Chosen and understood by the app's module for the DAW only.",
    )
    name: str = Field(min_length=1, max_length=255, pattern=rf"^{_NAME_CHAR}+$", description="The file's name, to show.")
    path: Optional[ManifestPath] = Field(description="The path of one of the version's files; null: missing when it was saved.")


class VersionManifestV3(_V3Model):
    """The files of one version of a project, saved by the StemHub desktop app."""

    manifest_version: Literal[3]
    daw: ManifestDaw
    main_path: ManifestPath = Field(
        description="What the DAW opens: a project file or, for a DAW whose project is a folder, the folder holding them."
    )
    project_files: list[ManifestFile] = Field(
        min_length=1, max_length=MAX_V3_FILES, description="The DAW's own files. Most DAWs have one."
    )
    assets: list[ManifestFile] = Field(max_length=MAX_V3_FILES, description="The other files: samples, MIDI files.")
    references: list[ManifestReference] = Field(
        max_length=MAX_V3_REFERENCES,
        description="The files the project uses that are missing, or that a restored project couldn't find by itself.",
    )

    @model_validator(mode="after")
    def _files_fit_together(self) -> "VersionManifestV3":
        paths = [file.path for file in (*self.project_files, *self.assets)]
        if len(paths) > MAX_V3_FILES:
            raise PydanticCustomError("too_many_files", f"A version has at most {MAX_V3_FILES} files")
        _check_restorable(paths)
        main_is_a_file = any(file.path == self.main_path for file in self.project_files)
        if not main_is_a_file and not all(file.path.startswith(f"{self.main_path}/") for file in self.project_files):
            raise PydanticCustomError("main_path", "main_path is neither a project file nor the folder of all of them")
        if len({reference.id for reference in self.references}) != len(self.references):
            raise PydanticCustomError("reference_id", "Two references have the same id")
        if any(reference.path is not None and reference.path not in set(paths) for reference in self.references):
            raise PydanticCustomError("reference_path", "A reference has the path of no file of the version")
        return self

    # What the version row keeps of any manifest, for lists that don't read it.
    @property
    def source_daw(self) -> str:
        return self.daw.name

    @property
    def source_project_filename(self) -> str:
        return self.main_path.rsplit("/", 1)[-1]


def _check_restorable(paths: list[str]) -> None:
    """Refuse files that would overwrite one another on macOS or Windows, which
    ignore case and accent encoding, or that need a file to also be a folder."""
    keys = {unicodedata.normalize("NFC", unicodedata.normalize("NFD", path).casefold()) for path in paths}
    if len(keys) != len(paths):
        raise PydanticCustomError("same_path", "Two files have the same path")
    for key in keys:
        parts = key.split("/")
        if any("/".join(parts[:depth]) in keys for depth in range(1, len(parts))):
            raise PydanticCustomError("file_as_folder", "A file has the path of a folder")


# ── Any version ──


def _manifest_version_tag(value: Any) -> Optional[str]:
    # manifest_version defaulted to 1 before v2, so older clients may omit it.
    if isinstance(value, dict):
        return str(value.get("manifest_version", 1))
    manifest_version = getattr(value, "manifest_version", None)
    return None if manifest_version is None else str(manifest_version)


VersionManifest = Annotated[
    Union[
        Annotated[VersionManifestV1, Tag("1")],
        Annotated[VersionManifestV2, Tag("2")],
        Annotated[VersionManifestV3, Tag("3")],
    ],
    Discriminator(_manifest_version_tag),
]


# ── JSON Schema ──

CONTRACT_PATH = Path(__file__).parents[2] / "contracts" / "manifest-v3.schema.json"


def render_json_schema() -> str:
    """The committed file's exact text."""
    schema = {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$id": "urn:stemhub:manifest:3",
        **VersionManifestV3.model_json_schema(),
    }
    return json.dumps(schema, indent=2, ensure_ascii=True) + "\n"


if __name__ == "__main__":
    CONTRACT_PATH.write_text(render_json_schema(), encoding="utf-8")
    print(f"Wrote {CONTRACT_PATH}")
