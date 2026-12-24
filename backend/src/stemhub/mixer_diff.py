"""The mixer of a project model (docs/project-model.md), and what differs between two.

Works for any DAW: values are in the model's units and insert 0 is the Master.
Effect slots keep their 0-based index; messages show them from 1.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

MASTER_INSERT_INDEX = 0
# What mixer_from_project_model needs of a project model.
MIXER_SECTIONS = ("mixer", "unsupported")


@dataclass(frozen=True)
class EffectSlot:
    index: int
    name: str | None
    internal_name: str | None
    enabled: bool | None
    dry_wet: float | None  # 0..1
    # The third-party or native plugin loaded in the slot.
    plugin_name: str | None


@dataclass(frozen=True)
class MixerInsert:
    index: int
    name: str | None
    enabled: bool | None
    volume: float | None  # Fader position: 1.0 is 100%.
    pan: float | None  # -1 (left) .. 1 (right)
    slots: tuple[EffectSlot, ...]


@dataclass(frozen=True)
class Mixer:
    inserts: tuple[MixerInsert, ...]
    file_sha256: str | None = None
    file_size_bytes: int | None = None
    # False when the project file's mixer couldn't be read whole.
    mixer_supported: bool = True
    # Whether an insert that isn't listed has default values, instead of not existing.
    default_inserts_implicit: bool = False


@dataclass(frozen=True)
class MixerDiffChange:
    type: str
    # None for project-level changes (project_file_changed).
    insert_index: int | None
    insert_name: str | None
    slot_index: int | None
    before: Any
    after: Any
    message: str


@dataclass(frozen=True)
class MixerDiffSummary:
    total_changes: int
    inserts_changed: int
    slots_changed: int
    parameter_changes: int


@dataclass(frozen=True)
class MixerDiffResult:
    summary: MixerDiffSummary
    changes: tuple[MixerDiffChange, ...]


def _slot_from_model(slot: dict) -> EffectSlot:
    # What the DAW calls the slot, when it says more than the plugin's name.
    labels: dict[str, Any] = {}
    for extension in slot.get("extensions", {}).values():
        labels = {**labels, **extension}
    return EffectSlot(
        index=slot["index"],
        name=labels.get("name"),
        internal_name=labels.get("internal_name"),
        enabled=slot["enabled"],
        dry_wet=slot["dry_wet"],
        plugin_name=slot["plugin"]["name"],
    )


def mixer_from_project_model(document: dict, *, sha256: str | None = None, size_bytes: int | None = None) -> Mixer:
    """The mixer of a project model, as JSON."""
    unsupported_paths = [entry["path"] for entry in document["unsupported"]]
    return Mixer(
        inserts=tuple(
            MixerInsert(
                index=insert["number"],
                name=insert["name"] or None,
                enabled=insert["enabled"],
                volume=insert["volume"]["fader"],
                pan=insert["pan"],
                slots=tuple(_slot_from_model(slot) for slot in insert["effect_slots"]),
            )
            for insert in document["mixer"]["inserts"]
        ),
        file_sha256=sha256,
        file_size_bytes=size_bytes,
        mixer_supported=not any(path == "" or path.startswith("/mixer") for path in unsupported_paths),
        default_inserts_implicit=True,
    )


def diff_mixers(
    base_mixer: Mixer,
    target_mixer: Mixer,
) -> MixerDiffResult:
    changes: list[MixerDiffChange] = []
    base_inserts = {insert.index: insert for insert in base_mixer.inserts}
    target_inserts = {insert.index: insert for insert in target_mixer.inserts}
    # Unknown content must never look like a mass deletion/addition.
    if not base_mixer.mixer_supported or not target_mixer.mixer_supported:
        base_inserts = {}
        target_inserts = {}
    elif base_mixer.default_inserts_implicit and target_mixer.default_inserts_implicit:
        for index in set(base_inserts) | set(target_inserts):
            default = MixerInsert(index=index, name=None, enabled=True, volume=1.0, pan=0.0, slots=())
            base_inserts.setdefault(index, default)
            target_inserts.setdefault(index, default)

    for insert_index in sorted(set(base_inserts) | set(target_inserts)):
        base_insert = base_inserts.get(insert_index)
        target_insert = target_inserts.get(insert_index)

        if base_insert is None and target_insert is not None:
            changes.append(
                MixerDiffChange(
                    type="insert_added",
                    insert_index=insert_index,
                    insert_name=target_insert.name,
                    slot_index=None,
                    before=None,
                    after=_serialize_insert(target_insert),
                    message=f'{_format_insert_label(insert_index, target_insert.name)} added',
                )
            )
            continue

        if base_insert is not None and target_insert is None:
            changes.append(
                MixerDiffChange(
                    type="insert_removed",
                    insert_index=insert_index,
                    insert_name=base_insert.name,
                    slot_index=None,
                    before=_serialize_insert(base_insert),
                    after=None,
                    message=f'{_format_insert_label(insert_index, base_insert.name)} removed',
                )
            )
            continue

        if base_insert is None or target_insert is None:
            continue

        insert_name = target_insert.name or base_insert.name

        if base_insert.name != target_insert.name:
            changes.append(
                MixerDiffChange(
                    type="insert_renamed",
                    insert_index=insert_index,
                    insert_name=insert_name,
                    slot_index=None,
                    before=base_insert.name,
                    after=target_insert.name,
                    message=(
                        f'{_format_insert_label(insert_index, base_insert.name)} renamed: '
                        f'{_format_text_value(base_insert.name)} -> {_format_text_value(target_insert.name)}'
                    ),
                )
            )

        if base_insert.enabled != target_insert.enabled:
            changes.append(
                MixerDiffChange(
                    type="insert_enabled_changed",
                    insert_index=insert_index,
                    insert_name=insert_name,
                    slot_index=None,
                    before=base_insert.enabled,
                    after=target_insert.enabled,
                    message=(
                        f'{_format_insert_label(insert_index, insert_name)} enabled changed: '
                        f'{_format_bool_value(base_insert.enabled)} -> {_format_bool_value(target_insert.enabled)}'
                    ),
                )
            )

        if base_insert.volume != target_insert.volume:
            changes.append(
                MixerDiffChange(
                    type="insert_volume_changed",
                    insert_index=insert_index,
                    insert_name=insert_name,
                    slot_index=None,
                    before=base_insert.volume,
                    after=target_insert.volume,
                    message=(
                        f'{_format_insert_label(insert_index, insert_name)} volume changed: '
                        f'{_format_percent(base_insert.volume)} -> {_format_percent(target_insert.volume)}'
                    ),
                )
            )

        if base_insert.pan != target_insert.pan:
            changes.append(
                MixerDiffChange(
                    type="insert_pan_changed",
                    insert_index=insert_index,
                    insert_name=insert_name,
                    slot_index=None,
                    before=base_insert.pan,
                    after=target_insert.pan,
                    message=(
                        f'{_format_insert_label(insert_index, insert_name)} pan changed: '
                        f'{_format_pan(base_insert.pan)} -> {_format_pan(target_insert.pan)}'
                    ),
                )
            )

        changes.extend(_diff_effect_slots(base_insert, target_insert))

    insert_changes = {change.insert_index for change in changes if change.type.startswith("insert_")}
    slot_changes = {
        (change.insert_index, change.slot_index)
        for change in changes
        if change.type.startswith("slot_") and change.slot_index is not None
    }
    parameter_change_types = {
        "insert_enabled_changed",
        "insert_volume_changed",
        "insert_pan_changed",
        "slot_enabled_changed",
        "slot_dry_wet_changed",
    }

    summary = MixerDiffSummary(
        total_changes=len(changes),
        inserts_changed=len(insert_changes),
        slots_changed=len(slot_changes),
        parameter_changes=sum(1 for change in changes if change.type in parameter_change_types),
    )

    if (
        summary.total_changes == 0
        and (not base_mixer.mixer_supported or not target_mixer.mixer_supported)
        and base_mixer.file_sha256 is not None
        and target_mixer.file_sha256 is not None
        and base_mixer.file_sha256 != target_mixer.file_sha256
    ):
        changes.append(
            MixerDiffChange(
                type="project_file_changed",
                insert_index=None,
                insert_name=None,
                slot_index=None,
                before={
                    "sha256": base_mixer.file_sha256,
                    "size_bytes": base_mixer.file_size_bytes,
                },
                after={
                    "sha256": target_mixer.file_sha256,
                    "size_bytes": target_mixer.file_size_bytes,
                },
                message=(
                    "The project file changed, but its mixer could not be read, "
                    "so no mixer diff is available."
                ),
            )
        )
        summary = MixerDiffSummary(
            total_changes=1,
            inserts_changed=0,
            slots_changed=0,
            parameter_changes=0,
        )

    return MixerDiffResult(summary=summary, changes=tuple(changes))


def _diff_effect_slots(
    base_insert: MixerInsert,
    target_insert: MixerInsert,
) -> list[MixerDiffChange]:
    changes: list[MixerDiffChange] = []
    base_slots = {slot.index: slot for slot in base_insert.slots}
    target_slots = {slot.index: slot for slot in target_insert.slots}
    insert_name = target_insert.name or base_insert.name

    for slot_index in sorted(set(base_slots) | set(target_slots)):
        base_slot = base_slots.get(slot_index)
        target_slot = target_slots.get(slot_index)

        if base_slot is None and target_slot is not None:
            changes.append(
                MixerDiffChange(
                    type="slot_added",
                    insert_index=target_insert.index,
                    insert_name=insert_name,
                    slot_index=slot_index,
                    before=None,
                    after=_serialize_slot(target_slot),
                    message=(
                        f'{_format_slot_label(target_insert.index, insert_name, slot_index)} added: '
                        f'{_format_text_value(target_slot.plugin_name or target_slot.name)}'
                    ),
                )
            )
            continue

        if base_slot is not None and target_slot is None:
            changes.append(
                MixerDiffChange(
                    type="slot_removed",
                    insert_index=base_insert.index,
                    insert_name=insert_name,
                    slot_index=slot_index,
                    before=_serialize_slot(base_slot),
                    after=None,
                    message=(
                        f'{_format_slot_label(base_insert.index, insert_name, slot_index)} removed: '
                        f'{_format_text_value(base_slot.plugin_name or base_slot.name)}'
                    ),
                )
            )
            continue

        if base_slot is None or target_slot is None:
            continue

        if base_slot.plugin_name != target_slot.plugin_name:
            changes.append(
                MixerDiffChange(
                    type="slot_plugin_changed",
                    insert_index=target_insert.index,
                    insert_name=insert_name,
                    slot_index=slot_index,
                    before=base_slot.plugin_name,
                    after=target_slot.plugin_name,
                    message=(
                        f'{_format_slot_label(target_insert.index, insert_name, slot_index)} plugin changed: '
                        f'{_format_text_value(base_slot.plugin_name)} -> {_format_text_value(target_slot.plugin_name)}'
                    ),
                )
            )

        if base_slot.enabled != target_slot.enabled:
            changes.append(
                MixerDiffChange(
                    type="slot_enabled_changed",
                    insert_index=target_insert.index,
                    insert_name=insert_name,
                    slot_index=slot_index,
                    before=base_slot.enabled,
                    after=target_slot.enabled,
                    message=(
                        f'{_format_slot_label(target_insert.index, insert_name, slot_index)} enabled changed: '
                        f'{_format_bool_value(base_slot.enabled)} -> {_format_bool_value(target_slot.enabled)}'
                    ),
                )
            )

        if base_slot.dry_wet != target_slot.dry_wet:
            changes.append(
                MixerDiffChange(
                    type="slot_dry_wet_changed",
                    insert_index=target_insert.index,
                    insert_name=insert_name,
                    slot_index=slot_index,
                    before=base_slot.dry_wet,
                    after=target_slot.dry_wet,
                    message=(
                        f'{_format_slot_label(target_insert.index, insert_name, slot_index)} dry/wet changed: '
                        f'{_format_percent(base_slot.dry_wet)} -> {_format_percent(target_slot.dry_wet)}'
                    ),
                )
            )

    return changes


def _serialize_insert(insert: MixerInsert) -> dict[str, Any]:
    return {
        "index": insert.index,
        "name": insert.name,
        "enabled": insert.enabled,
        "volume": insert.volume,
        "pan": insert.pan,
        "slots": [_serialize_slot(slot) for slot in insert.slots],
    }


def _serialize_slot(slot: EffectSlot) -> dict[str, Any]:
    return {
        "index": slot.index,
        "name": slot.name,
        "internal_name": slot.internal_name,
        "enabled": slot.enabled,
        "dry_wet": slot.dry_wet,
        "plugin_name": slot.plugin_name,
    }


def _format_insert_label(insert_index: int, insert_name: str | None) -> str:
    label = "Master" if insert_index == MASTER_INSERT_INDEX else f"Insert {insert_index}"
    if insert_name and insert_name != label:
        return f'{label} "{insert_name}"'
    return label


def _format_slot_label(insert_index: int, insert_name: str | None, slot_index: int) -> str:
    # DAWs show effect slots from 1; slot_index is 0-based.
    return f"{_format_insert_label(insert_index, insert_name)} effect slot {slot_index + 1}"


def _format_text_value(value: str | None) -> str:
    if value is None:
        return "None"
    return f'"{value}"'


def _format_bool_value(value: bool | None) -> str:
    if value is None:
        return "None"
    return "on" if value else "off"


def _format_percent(value: float | None) -> str:
    """0.859375 -> "85.94%"."""
    if value is None:
        return "None"
    return f"{round(value * 100, 2):g}%"


def _format_pan(value: float | None) -> str:
    """-0.3 -> "30% left"."""
    if not value:
        return "None" if value is None else "center"
    return f"{_format_percent(abs(value))} {'left' if value < 0 else 'right'}"
