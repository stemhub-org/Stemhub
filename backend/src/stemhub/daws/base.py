"""What the backend needs from a DAW: recognizing its projects, and reading them."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from stemhub.project_model.schema import ProjectModel


class ProjectReadError(ValueError):
    """Why a project file can't be read, in words a user can be shown."""


@dataclass(frozen=True)
class ProjectReader:
    """Turns a project file into the DAW-neutral project model.

    What the file holds but the reader can't decode, such as something new in a
    DAW version, is listed in the model's ``unsupported``: never dropped silently.
    """

    # Part of the cache key: a new one makes every project file be read again.
    version: str
    # Blocking. Raises ProjectReadError when this version will never read the file,
    # and nothing else for that: any other failure is tried again.
    read: Callable[[Path], ProjectModel]


@dataclass(frozen=True)
class DawAdapter:
    name: str  # As stored in Version.source_daw, and shown.
    project_extensions: tuple[str, ...]  # Lowercase, with the dot.
    # None while StemHub can save the DAW's projects but not look inside them.
    reader: ProjectReader | None = None
