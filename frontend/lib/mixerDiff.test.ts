import { describe, expect, it } from "vitest";
import type { MixerDiffChange } from "@/types/project";
import { changeLabel, describeChange, insertLabel, mixerDiffSummaryLine } from "./mixerDiff";

function change(overrides: Partial<MixerDiffChange> = {}): MixerDiffChange {
    return {
        type: "insert_volume_changed",
        insert_index: 1,
        insert_name: "Kick",
        slot_index: null,
        before: 9984,
        after: 10752,
        message: "",
        ...overrides,
    };
}

describe("insertLabel", () => {
    it("uses the insert's own name, then its number", () => {
        expect(insertLabel(change())).toBe("Kick");
        expect(insertLabel(change({ insert_index: 4, insert_name: null }))).toBe("Insert 4");
        expect(insertLabel(change({ insert_index: 0, insert_name: "Master" }))).toBe("Master");
        expect(insertLabel(change({ insert_index: null, insert_name: null }))).toBe("Projet");
    });
});

describe("changeLabel", () => {
    it("says which setting changed, and in which effect slot", () => {
        expect(changeLabel(change())).toBe("Volume");
        expect(changeLabel(change({ type: "insert_renamed" }))).toBe("Nom");
        expect(changeLabel(change({ type: "insert_added" }))).toBe("Insert ajouté");
        expect(changeLabel(change({ type: "slot_plugin_changed", slot_index: 1 }))).toBe("Slot 2 · Effet");
        expect(changeLabel(change({ type: "slot_dry_wet_changed", slot_index: 0 }))).toBe("Slot 1 · Dry/wet");
    });

    it("still reads well for a change type added later on the backend", () => {
        expect(changeLabel(change({ type: "insert_stereo_separation_changed" }))).toBe("Stereo separation");
    });
});

describe("describeChange", () => {
    it("reads FL Studio's volume as a percentage, with a level to draw", () => {
        const view = describeChange(change());
        expect([view.before, view.after]).toEqual(["78\u00a0%", "84\u00a0%"]);
        expect(view.levels).toEqual({ before: 0.78, after: 0.84 });
    });

    it("keeps the drawn level within the bar for a volume above 100 %", () => {
        const view = describeChange(change({ after: 16000 }));
        expect(view.after).toBe("125\u00a0%");
        expect(view.levels?.after).toBe(1);
    });

    it("reads the pan as a side", () => {
        const view = describeChange(change({ type: "insert_pan_changed", before: 0, after: 768 }));
        expect([view.before, view.after]).toEqual(["Centre", "12\u00a0% à droite"]);
        expect(view.levels).toBeNull();
        expect(describeChange(change({ type: "insert_pan_changed", after: -6400 })).after).toBe("100\u00a0% à gauche");
    });

    it("reads an effect's dry/wet, name and state", () => {
        expect(describeChange(change({ type: "slot_dry_wet_changed", slot_index: 1, before: 2560, after: 1408 }))).toMatchObject({
            before: "40\u00a0%",
            after: "22\u00a0%",
        });
        expect(describeChange(change({ type: "slot_plugin_changed", before: null, after: "Fruity Convolver" }))).toMatchObject({
            before: "—",
            after: "Fruity Convolver",
        });
        expect(describeChange(change({ type: "insert_enabled_changed", before: true, after: false }))).toMatchObject({
            before: "Actif",
            after: "Coupé",
        });
    });

    it("names an added or removed insert or effect", () => {
        expect(describeChange(change({ type: "slot_added", before: null, after: { plugin_name: "Fruity Limiter" } })).after).toBe("Fruity Limiter");
        expect(describeChange(change({ type: "insert_added", before: null, after: { index: 3, name: "Lead" } })).after).toBe("Lead");
        expect(describeChange(change({ type: "insert_added", before: null, after: { index: 3, name: null } })).after).toBe("Présent");
    });
});

describe("mixerDiffSummaryLine", () => {
    it("counts changes, inserts and effect slots", () => {
        const summary = { total_changes: 2, inserts_changed: 1, slots_changed: 1, parameter_changes: 1 };
        expect(mixerDiffSummaryLine(summary)).toBe("2 changements · 1 insert · 1 slot d’effet");
    });
});
