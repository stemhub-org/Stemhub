"""The DAWs StemHub knows, each behind one adapter.

Everything specific to a DAW lives in its own module here; the rest of the
backend asks this registry and works on the DAW-neutral project model. To add a
DAW, write its adapter and list it in ``ADAPTERS``.

A version from a DAW that isn't listed is saved and restored like any other: it
only has no comparison and no project model.
"""
from __future__ import annotations

from stemhub.manifests import blob_refs
from stemhub.models import Version

from .ableton_live import ABLETON_LIVE
from .base import DawAdapter, ProjectReader, ProjectReadError
from .fl_studio import FL_STUDIO

__all__ = [
    "ADAPTERS",
    "DawAdapter",
    "ProjectReadError",
    "ProjectReader",
    "adapter_for",
    "adapter_named",
    "readable_daws",
    "reader_for",
]

ADAPTERS: tuple[DawAdapter, ...] = (FL_STUDIO, ABLETON_LIVE)


def adapter_named(name: str) -> DawAdapter | None:
    """The adapter of the DAW with this name, ignoring case and extra spaces."""
    key = " ".join(name.split()).casefold()
    return next((adapter for adapter in ADAPTERS if adapter.name.casefold() == key), None)


def adapter_for(version: Version) -> DawAdapter | None:
    """The adapter of the DAW a version was saved with, or None if unknown."""
    if version.source_daw:
        return adapter_named(version.source_daw)
    # Old versions may not say: their project file's extension does.
    project_file, _ = blob_refs(version.manifest_json)
    for name in (version.source_project_filename, project_file.path if project_file else None):
        for adapter in ADAPTERS:
            if name and name.lower().endswith(adapter.project_extensions):
                return adapter
    return None


def reader_for(version: Version) -> ProjectReader | None:
    adapter = adapter_for(version)
    return adapter.reader if adapter else None


def readable_daws() -> str:
    """The DAWs whose projects can be read, for messages: "FL Studio"."""
    return " and ".join(adapter.name for adapter in ADAPTERS if adapter.reader)
