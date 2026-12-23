"""FL Studio: reading .flp projects.

- ``reader``: a project file -> the project model, through PyFLP;
- ``flp_events``: the raw events of a project file, read and written back unchanged;
- ``flp_bundle``: zipped projects (FL's "Zipped loop package");
- ``units``: FL Studio raw values <-> model units, exactly invertible.
"""
from stemhub.daws.base import DawAdapter, ProjectReader

from .reader import READER_VERSION, read_flp

FL_STUDIO = DawAdapter(
    name="FL Studio",
    project_extensions=(".flp",),
    reader=ProjectReader(version=READER_VERSION, read=read_flp),
)
