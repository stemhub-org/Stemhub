"""The mixer PyFLP reads from an FL Studio project, in FL Studio's raw units.

For the tests of the pinned parser: the backend itself reads projects with
stemhub.daws.fl_studio.reader, in the project model's units.
"""
from __future__ import annotations

import logging
from typing import Any

from stemhub.mixer_diff import EffectSlot, Mixer, MixerInsert

logger = logging.getLogger(__name__)

# PyFLP numbers inserts from -1 (Master); FL Studio from 0.
PYFLP_TO_FL_INSERT_OFFSET = 1


def parse_fl_mixer(
    project: Any,
) -> Mixer:
    inserts: list[MixerInsert] = []

    for insert in getattr(project, "mixer", []):
        iid = _safe_model_attr(insert, "iid")
        if iid is None:
            continue

        slots = _parse_effect_slots(insert)
        inserts.append(
            MixerInsert(
                index=int(iid) + PYFLP_TO_FL_INSERT_OFFSET,
                name=_normalize_optional_text(_safe_model_attr(insert, "name")),
                enabled=_coerce_optional_bool(_safe_model_attr(insert, "enabled")),
                volume=_coerce_optional_int(_safe_model_attr(insert, "volume")),
                pan=_coerce_optional_int(_safe_model_attr(insert, "pan")),
                slots=slots,
            )
        )

    inserts.sort(key=lambda item: item.index)
    return Mixer(
        inserts=tuple(inserts),
        mixer_supported=len(inserts) > 0,
    )


def _parse_effect_slots(insert: Any) -> tuple[EffectSlot, ...]:
    slots: list[EffectSlot] = []

    try:
        for slot in insert:
            name = _normalize_optional_text(_safe_model_attr(slot, "name"))
            internal_name = _normalize_optional_text(_safe_model_attr(slot, "internal_name"))
            plugin_name = _resolve_slot_plugin_name(slot, name=name, internal_name=internal_name)
            if not any((name, internal_name, plugin_name)):
                continue

            slot_index = _safe_model_attr(slot, "index")
            if slot_index is None:
                continue

            slots.append(
                EffectSlot(
                    index=int(slot_index),
                    name=name,
                    internal_name=internal_name,
                    enabled=_coerce_optional_bool(_safe_model_attr(slot, "enabled")),
                    dry_wet=_coerce_optional_int(_safe_model_attr(slot, "mix")),
                    plugin_name=plugin_name,
                )
            )
    except Exception as exc:
        logger.warning(
            "mixer insert slot extraction stopped early: iid=%s slots_collected=%d error=%s",
            _safe_model_attr(insert, "iid"),
            len(slots),
            exc,
        )
        return tuple(slots)

    slots.sort(key=lambda item: item.index)
    return tuple(slots)


def _resolve_slot_plugin_name(
    slot: Any,
    *,
    name: str | None,
    internal_name: str | None,
) -> str | None:
    plugin = _safe_model_attr(slot, "plugin")
    plugin_type = type(plugin).__name__ if plugin is not None else None
    plugin_type = _normalize_optional_text(plugin_type)

    if internal_name and internal_name.lower() != "fruity wrapper":
        return internal_name
    if name:
        return name
    if internal_name:
        return internal_name
    return plugin_type


def _normalize_optional_text(value: Any) -> str | None:
    if value is None:
        return None

    text = str(value).strip()
    return text or None


def _safe_model_attr(obj: Any, name: str) -> Any:
    try:
        return getattr(obj, name, None)
    except Exception:
        return None


def _coerce_optional_int(value: Any) -> int | None:
    if value is None:
        return None
    return int(value)


def _coerce_optional_bool(value: Any) -> bool | None:
    if value is None:
        return None
    return bool(value)
