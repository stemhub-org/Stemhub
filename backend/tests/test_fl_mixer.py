from __future__ import annotations

from fl_mixer_probe import parse_fl_mixer
from stemhub.mixer_diff import EffectSlot, Mixer, MixerInsert


class FakePlugin:
    pass


class FakeSlot:
    """Mimics a PyFLP mixer slot (PyFLP's attribute names, e.g. ``mix``)."""

    def __init__(
        self,
        *,
        index: int | None,
        name: str | None = None,
        internal_name: str | None = None,
        enabled: bool | None = None,
        mix: int | None = None,
        plugin=None,
    ) -> None:
        self.index = index
        self.name = name
        self.internal_name = internal_name
        self.enabled = enabled
        self.mix = mix
        self.plugin = plugin


class FakeInsert:
    """Mimics a PyFLP mixer insert (PyFLP numbering: Master is iid -1)."""

    def __init__(
        self,
        *,
        iid: int | None,
        name: str | None = None,
        enabled: bool | None = None,
        volume: int | None = None,
        pan: int | None = None,
        slots: list[FakeSlot] | None = None,
    ) -> None:
        self.iid = iid
        self.name = name
        self.enabled = enabled
        self.volume = volume
        self.pan = pan
        self._slots = slots or []
        self.routes = ()

    def __iter__(self):
        return iter(self._slots)


class FakeInsertMissingParams:
    """Reproduces PyFLP_v2's Insert.__iter__ raising KeyError("params") when the
    mixer params event doesn't cover this insert's index (see issue #240:
    "Partial mixer inserts from some FL projects can crash snapshot extraction").
    """

    def __init__(self, *, iid: int | None, name: str | None = None) -> None:
        self.iid = iid
        self.name = name
        self.enabled = None
        self.volume = None
        self.pan = None

    def __iter__(self):
        def _raise():
            raise KeyError("params")
            yield  # pragma: no cover - unreachable, keeps this a generator function

        return _raise()


class FakeProject:
    def __init__(self, mixer) -> None:
        self.mixer = mixer


def test_parse_fl_mixer_normalizes_inserts_and_effect_slots() -> None:
    project = FakeProject(
        mixer=[
            FakeInsert(
                iid=3,
                name="Drums",
                enabled=True,
                volume=12800,
                pan=-120,
                slots=[
                    FakeSlot(index=1, name="Soft Clipper", internal_name="Fruity Soft Clipper", enabled=True, mix=6400, plugin=FakePlugin()),
                    FakeSlot(index=4, name=None, internal_name=None, enabled=False, mix=0, plugin=None),
                ],
            ),
            FakeInsert(
                iid=1,
                name=None,
                enabled=False,
                volume=10000,
                pan=0,
                slots=[
                    FakeSlot(index=2, name="Valhalla", internal_name="Fruity Wrapper", enabled=True, mix=3200, plugin=FakePlugin()),
                ],
            ),
        ]
    )

    mixer = parse_fl_mixer(project)

    assert mixer == Mixer(
        inserts=(
            MixerInsert(
                index=2,
                name=None,
                enabled=False,
                volume=10000,
                pan=0,
                slots=(
                    EffectSlot(
                        index=2,
                        name="Valhalla",
                        internal_name="Fruity Wrapper",
                        enabled=True,
                        dry_wet=3200,
                        plugin_name="Valhalla",
                    ),
                ),
            ),
            MixerInsert(
                index=4,
                name="Drums",
                enabled=True,
                volume=12800,
                pan=-120,
                slots=(
                    EffectSlot(
                        index=1,
                        name="Soft Clipper",
                        internal_name="Fruity Soft Clipper",
                        enabled=True,
                        dry_wet=6400,
                        plugin_name="Fruity Soft Clipper",
                    ),
                ),
            ),
        )
    )


def test_parse_fl_mixer_keeps_master_insert_and_uses_fl_numbering() -> None:
    # PyFLP yields Master as iid -1 and FL insert N as iid N - 1.
    project = FakeProject(
        mixer=[
            FakeInsert(
                iid=-1,
                name="Master",
                enabled=True,
                volume=12800,
                pan=0,
                slots=[
                    FakeSlot(index=0, name="Limiter", internal_name="Fruity Limiter", enabled=True, mix=12800, plugin=FakePlugin()),
                ],
            ),
            FakeInsert(iid=0, name="Audio track"),
            FakeInsert(iid=None, name="Unindexed"),
        ]
    )

    mixer = parse_fl_mixer(project)

    assert mixer.inserts == (
        MixerInsert(
            index=0,
            name="Master",
            enabled=True,
            volume=12800,
            pan=0,
            slots=(
                EffectSlot(
                    index=0,
                    name="Limiter",
                    internal_name="Fruity Limiter",
                    enabled=True,
                    dry_wet=12800,
                    plugin_name="Fruity Limiter",
                ),
            ),
        ),
        MixerInsert(index=1, name="Audio track", enabled=None, volume=None, pan=None, slots=()),
    )


def test_parse_fl_mixer_survives_insert_missing_params(caplog) -> None:
    """Regression test for issue #240: an insert whose mixer params event is
    missing must not crash mixer extraction; it should degrade to an
    insert with no slots and log why, instead of failing silently."""
    project = FakeProject(
        mixer=[FakeInsertMissingParams(iid=61, name="Insert 61 (VST, unknown marker)")]
    )

    with caplog.at_level("WARNING"):
        mixer = parse_fl_mixer(project)

    assert mixer.inserts == (
        MixerInsert(
            index=62,
            name="Insert 61 (VST, unknown marker)",
            enabled=None,
            volume=None,
            pan=None,
            slots=(),
        ),
    )
    assert mixer.mixer_supported is True
    assert "iid=61" in caplog.text
    assert "params" in caplog.text
