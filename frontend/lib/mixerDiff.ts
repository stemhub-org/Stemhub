import { plural } from "@/lib/format";
import type { MixerDiffChange, MixerDiffSummary } from "@/types/project";

// The API sends the numbers FL Studio saves in its project file. What they mean, from PyFLP's
// documentation of the mixer: volume 12800 is 100 %, pan goes from -6400 (left) to 6400 (right),
// and an effect's dry/wet is fully wet at 6400.
const FULL_VOLUME = 12800;
const FULL_PAN = 6400;
const FULL_WET = 6400;

const SETTINGS: Record<string, string> = {
    volume: "Volume",
    pan: "Panoramique",
    dry_wet: "Dry/wet",
    plugin: "Effet",
    enabled: "État",
    renamed: "Nom",
};

const WHOLE: Record<string, string> = {
    insert_added: "Insert ajouté",
    insert_removed: "Insert retiré",
    slot_added: "Effet ajouté",
    slot_removed: "Effet retiré",
};

const propertyOf = (change: MixerDiffChange) => change.type.replace(/^(insert|slot)_/, "").replace(/_changed$/, "");

/** Where the change is: "Master", the insert's own name, or "Insert 3" when it has none. */
export function insertLabel(change: MixerDiffChange): string {
    if (change.insert_index === null) return "Projet";
    if (change.insert_index === 0) return "Master";
    return change.insert_name || `Insert ${change.insert_index}`;
}

/**
 * What changed on the insert: "Volume", "Slot 2 · Dry/wet"…
 * A type added later on the backend still gets a label, from its own name.
 */
export function changeLabel(change: MixerDiffChange): string {
    const property = propertyOf(change);
    const words = property.replace(/_/g, " ");
    const label = WHOLE[change.type] ?? SETTINGS[property] ?? words.charAt(0).toUpperCase() + words.slice(1);
    // FL Studio shows effect slots from 1; slot_index is 0-based.
    return change.slot_index === null ? label : `Slot ${change.slot_index + 1} · ${label}`;
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}\u00a0%`;

function panText(value: number): string {
    const rounded = Math.round((value / FULL_PAN) * 100);
    if (rounded === 0) return "Centre";
    return `${Math.abs(rounded)}\u00a0% à ${rounded < 0 ? "gauche" : "droite"}`;
}

function valueText(property: string, value: unknown): string {
    if (value === null || value === undefined) return "—";
    if (typeof value === "boolean") return value ? "Actif" : "Coupé";
    if (typeof value === "number") {
        if (property === "volume") return percent(value / FULL_VOLUME);
        if (property === "dry_wet") return percent(value / FULL_WET);
        if (property === "pan") return panText(value);
        return String(value);
    }
    if (typeof value === "object") {
        // An added or removed insert or effect is sent whole: show its name.
        const { plugin_name, name } = value as { plugin_name?: unknown; name?: unknown };
        if (typeof plugin_name === "string" && plugin_name) return plugin_name;
        if (typeof name === "string" && name) return name;
        return "Présent";
    }
    return String(value);
}

/** From 0 to 1, for the settings that read as a level; null for the others. */
function levelOf(property: string, value: unknown): number | null {
    const full = property === "volume" ? FULL_VOLUME : property === "dry_wet" ? FULL_WET : null;
    if (full === null || typeof value !== "number") return null;
    return Math.min(1, Math.max(0, value / full));
}

export interface ChangeView {
    place: string;
    setting: string;
    before: string;
    after: string;
    /** The two levels to draw, when both sides have one. */
    levels: { before: number; after: number } | null;
}

/** A mixer change in words a producer reads: "Rhodes", "Volume", "78 %", "84 %". */
export function describeChange(change: MixerDiffChange): ChangeView {
    const property = propertyOf(change);
    const before = levelOf(property, change.before);
    const after = levelOf(property, change.after);
    return {
        place: insertLabel(change),
        setting: changeLabel(change),
        before: valueText(property, change.before),
        after: valueText(property, change.after),
        levels: before === null || after === null ? null : { before, after },
    };
}

/** "3 changements · 2 inserts · 1 slot d’effet". */
export function mixerDiffSummaryLine(summary: MixerDiffSummary): string {
    return [
        plural(summary.total_changes, "changement"),
        plural(summary.inserts_changed, "insert"),
        plural(summary.slots_changed, "slot d’effet", "slots d’effet"),
    ].join(" · ");
}
