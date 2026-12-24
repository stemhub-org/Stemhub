"""The DAW registry (stemhub.daws): the only place that names a DAW."""
import re
from dataclasses import replace
from pathlib import Path

import pytest

from history_helpers import manifest
from stemhub import daws
from stemhub.daws import ABLETON_LIVE, FL_STUDIO, adapter_for, adapter_named, readable_daws
from stemhub.mixer_compare import why_not_comparable
from stemhub.models import Version

SOURCE = Path(daws.__file__).parents[1]


def _version(source_daw=None, filename=None, manifest_json=None) -> Version:
    return Version(source_daw=source_daw, source_project_filename=filename, manifest_json=manifest_json)


@pytest.mark.parametrize("name", ["FL Studio", "fl studio", "  FL   STUDIO "])
def test_a_daw_is_found_however_its_name_is_typed(name):
    assert adapter_named(name) is FL_STUDIO


@pytest.mark.parametrize(
    ("version", "adapter"),
    [
        (_version("Ableton Live"), ABLETON_LIVE),
        (_version(filename="Song.FLP"), FL_STUDIO),
        (_version(filename="Song.als"), ABLETON_LIVE),
        (_version(manifest_json=manifest()), FL_STUDIO),
        # What the version says wins over its file's name.
        (_version("Ableton Live", filename="Song.flp"), ABLETON_LIVE),
        (_version("Reaper", filename="Song.rpp"), None),
        (_version(), None),
    ],
)
def test_the_daw_of_a_version(version, adapter):
    assert adapter_for(version) is adapter


def test_only_projects_of_one_readable_daw_are_compared(monkeypatch):
    fl_studio, ableton, unknown = _version("FL Studio"), _version("Ableton Live"), _version("Reaper")
    assert why_not_comparable(fl_studio, fl_studio) is None
    for other in (ableton, unknown):
        assert why_not_comparable(fl_studio, other) == "Only FL Studio projects can be compared"
        assert why_not_comparable(other, fl_studio) == "Only FL Studio projects can be compared"

    # Once a second DAW has a reader, nothing else has to change.
    monkeypatch.setattr(daws, "ADAPTERS", (FL_STUDIO, replace(ABLETON_LIVE, reader=FL_STUDIO.reader)))
    assert readable_daws() == "FL Studio and Ableton Live"
    assert why_not_comparable(ableton, ableton) is None
    assert why_not_comparable(fl_studio, ableton) == "Only projects of the same DAW can be compared"


def test_no_route_names_a_daw_or_a_storage_provider():
    named = re.compile(r"FL.Studio|\bflp?\b|\.flp|pyflp|ableton|\bgcs\b|google|\bs3\b|\br2\b|localfs", re.IGNORECASE)
    files = [*(SOURCE / "routers").glob("*.py"), *(SOURCE / name for name in ("mixer_compare.py", "mixer_diff.py", "manifests.py"))]
    found = [
        f"{file.name}:{number}: {line.strip()}"
        for file in files
        for number, line in enumerate(file.read_text().splitlines(), start=1)
        if named.search(line)
    ]
    assert found == []
