from stemhub.mixer_diff import (
    EffectSlot,
    Mixer,
    MixerInsert,
    diff_mixers,
    mixer_from_project_model,
)


def test_diff_mixers_reports_expected_change_types() -> None:
    base_mixer = Mixer(
        inserts=(
            MixerInsert(
                index=2,
                name="Old Bus",
                enabled=True,
                volume=1.0,
                pan=-0.3,
                slots=(
                    EffectSlot(
                        index=0,
                        name="Balance",
                        internal_name="Fruity Balance",
                        enabled=True,
                        dry_wet=0.25,
                        plugin_name="Fruity Balance",
                    ),
                ),
            ),
            MixerInsert(
                index=7,
                name="Remove Me",
                enabled=True,
                volume=0.8,
                pan=0.0,
                slots=(),
            ),
        )
    )
    target_mixer = Mixer(
        inserts=(
            MixerInsert(
                index=2,
                name="Drum Bus",
                enabled=False,
                volume=1.1,
                pan=0.3,
                slots=(
                    EffectSlot(
                        index=0,
                        name="Soft Clipper",
                        internal_name="Fruity Soft Clipper",
                        enabled=False,
                        dry_wet=0.5,
                        plugin_name="Fruity Soft Clipper",
                    ),
                    EffectSlot(
                        index=1,
                        name="Stereo Enhancer",
                        internal_name="Fruity Stereo Enhancer",
                        enabled=True,
                        dry_wet=0.125,
                        plugin_name="Fruity Stereo Enhancer",
                    ),
                ),
            ),
            MixerInsert(
                index=9,
                name="Added",
                enabled=True,
                volume=1.0,
                pan=0.0,
                slots=(),
            ),
        )
    )

    diff_result = diff_mixers(base_mixer, target_mixer)

    assert [change.type for change in diff_result.changes] == [
        "insert_renamed",
        "insert_enabled_changed",
        "insert_volume_changed",
        "insert_pan_changed",
        "slot_plugin_changed",
        "slot_enabled_changed",
        "slot_dry_wet_changed",
        "slot_added",
        "insert_removed",
        "insert_added",
    ]
    assert diff_result.summary.total_changes == 10
    assert diff_result.summary.inserts_changed == 3
    assert diff_result.summary.slots_changed == 2
    assert diff_result.summary.parameter_changes == 5


def test_diff_mixers_numbers_effect_slots_as_daws_display_them() -> None:
    # Slot indexes are 0-based; DAWs show the first effect slot as 1.
    def mixer_with_slot(dry_wet: float) -> Mixer:
        slot = EffectSlot(
            index=0,
            name="Balance",
            internal_name="Fruity Balance",
            enabled=True,
            dry_wet=dry_wet,
            plugin_name="Fruity Balance",
        )
        return Mixer(
            inserts=(MixerInsert(index=2, name="Drum Bus", enabled=True, volume=1.0, pan=0.0, slots=(slot,)),)
        )

    diff_result = diff_mixers(mixer_with_slot(0.25), mixer_with_slot(0.5))

    assert [
        (change.type, change.insert_index, change.slot_index, change.before, change.after, change.message)
        for change in diff_result.changes
    ] == [
        (
            "slot_dry_wet_changed",
            2,
            0,
            0.25,
            0.5,
            'Insert 2 "Drum Bus" effect slot 1 dry/wet changed: 25% -> 50%',
        ),
    ]


def test_diff_mixers_serializes_added_inserts_with_the_new_field_names() -> None:
    slot = EffectSlot(
        index=3,
        name="Limiter",
        internal_name="Fruity Limiter",
        enabled=True,
        dry_wet=1.0,
        plugin_name="Fruity Limiter",
    )
    added = MixerInsert(index=4, name="Vocals", enabled=True, volume=1.0, pan=0.0, slots=(slot,))

    diff_result = diff_mixers(Mixer(inserts=()), Mixer(inserts=(added,)))

    assert len(diff_result.changes) == 1
    change = diff_result.changes[0]
    assert change.type == "insert_added"
    assert change.insert_index == 4
    assert change.after == {
        "index": 4,
        "name": "Vocals",
        "enabled": True,
        "volume": 1.0,
        "pan": 0.0,
        "slots": [
            {
                "index": 3,
                "name": "Limiter",
                "internal_name": "Fruity Limiter",
                "enabled": True,
                "dry_wet": 1.0,
                "plugin_name": "Fruity Limiter",
            }
        ],
    }


def test_diff_mixers_reports_a_project_file_change_when_the_mixer_is_unreadable() -> None:
    base_mixer = Mixer(
        inserts=(),
        file_sha256="old-hash",
        file_size_bytes=100,
        mixer_supported=False,
    )
    target_mixer = Mixer(
        inserts=(),
        file_sha256="new-hash",
        file_size_bytes=120,
        mixer_supported=False,
    )

    diff_result = diff_mixers(base_mixer, target_mixer)

    assert diff_result.summary.total_changes == 1
    assert diff_result.summary.inserts_changed == 0
    assert diff_result.summary.slots_changed == 0
    assert diff_result.summary.parameter_changes == 0
    assert len(diff_result.changes) == 1
    change = diff_result.changes[0]
    assert change.type == "project_file_changed"
    assert change.insert_index is None
    assert change.before == {"sha256": "old-hash", "size_bytes": 100}
    assert change.after == {"sha256": "new-hash", "size_bytes": 120}
    assert "project file" in change.message
    assert "binary" not in change.message
    assert "snapshot" not in change.message


def _mixer(*, volume: float = 1.0, pan: float = 0.0) -> Mixer:
    return Mixer(inserts=(MixerInsert(index=0, name="Master", enabled=True, volume=volume, pan=pan, slots=()),))


def test_diff_mixers_shows_levels_as_a_daw_does() -> None:
    result = diff_mixers(_mixer(volume=11000 / 12800, pan=-0.3), _mixer(volume=1.25, pan=0.0))

    assert [(change.type, change.before, change.after, change.message) for change in result.changes] == [
        ("insert_volume_changed", 0.859375, 1.25, "Master volume changed: 85.94% -> 125%"),
        ("insert_pan_changed", -0.3, 0.0, "Master pan changed: 30% left -> center"),
    ]
    assert result.summary.inserts_changed == 1
    assert result.summary.parameter_changes == 2
    [_, pan] = diff_mixers(_mixer(), _mixer(volume=0.5, pan=1.0)).changes
    assert pan.message == "Master pan changed: center -> 100% right"


def test_a_slot_keeps_the_names_its_daw_gives_it() -> None:
    def document(extensions: dict) -> dict:
        slot = {"index": 0, "enabled": True, "dry_wet": 1.0, "plugin": {"name": "OTT"}, "extensions": extensions}
        insert = {"number": 1, "name": "", "enabled": True, "volume": {"fader": 1.0}, "pan": 0.0, "effect_slots": [slot]}
        return {"mixer": {"inserts": [insert]}, "unsupported": []}

    def slot_names(extensions: dict) -> tuple:
        [insert] = mixer_from_project_model(document(extensions)).inserts
        return insert.slots[0].name, insert.slots[0].internal_name, insert.slots[0].plugin_name

    assert slot_names({"some_daw": {"name": "Squash", "internal_name": "Wrapper"}}) == ("Squash", "Wrapper", "OTT")
    assert slot_names({}) == (None, None, "OTT")
