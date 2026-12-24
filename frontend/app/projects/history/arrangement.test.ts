import { describe, expect, it } from "vitest";
import { bucketOf, clipBarsOf, layoutArrangement } from "./arrangement";

// local times, so the days don't depend on the machine's time zone
const at = (day: number, hour = 12) => new Date(2026, 10, day, hour).toISOString();
const now = new Date(2026, 10, 6, 18);

describe("layoutArrangement", () => {
    it("puts versions saved the same day side by side, in a column wide enough for the busiest branch", () => {
        const { columns, clips } = layoutArrangement(
            [
                { id: "Principale", versions: [{ id: "a", createdAt: at(4, 10) }, { id: "b", createdAt: at(4, 16) }] },
                { id: "alt", versions: [{ id: "c", createdAt: at(4, 11) }] },
            ],
            "days",
            now,
        );

        expect(columns.map((column) => column.label)).toEqual(["04/11", "5", "AUJ."]);
        expect(columns[0].width).toBe(128);
        expect(clips.a.x).toBeLessThan(clips.b.x);
        expect(clips.b.x + clips.b.width).toBeLessThanOrEqual(columns[1].x);
        expect(clips.c.x).toBe(clips.a.x);
    });

    it("squeezes a long run of empty days into one column", () => {
        const { columns } = layoutArrangement([{ id: "Principale", versions: [{ id: "a", createdAt: at(1) }] }], "days", now);

        expect(columns.map((column) => column.label)).toEqual(["01/11", "4 j", "AUJ."]);
        expect(columns[1].gap).toBe(true);
    });

    it("groups versions by week in the weeks zoom", () => {
        const { columns, clips } = layoutArrangement(
            [{ id: "Principale", versions: [{ id: "a", createdAt: at(2) }, { id: "b", createdAt: at(5) }] }],
            "weeks",
            now,
        );

        expect(columns.map((column) => column.label)).toEqual(["CETTE SEM."]);
        expect(clips.b.x).toBeGreaterThan(clips.a.x);
    });

    it("still places a version saved after today, when a computer's clock was ahead", () => {
        const { columns, clips } = layoutArrangement([{ id: "Principale", versions: [{ id: "a", createdAt: at(8) }] }], "days", now);

        expect(columns.map((column) => column.label)).toEqual(["AUJ.", "7", "8"]);
        expect(clips.a).toBeDefined();
    });

    it("starts a branch where it was created, before its first version", () => {
        const { starts, clips } = layoutArrangement(
            [{ id: "alt", createdAt: at(4), versions: [{ id: "a", createdAt: at(6) }] }],
            "days",
            now,
        );

        expect(starts.alt).toBe(0);
        expect(clips.a.x).toBeGreaterThan(starts.alt);
    });
});

describe("bucketOf", () => {
    it("starts a week on Monday", () => {
        // 2026-11-08 is a Sunday
        expect(bucketOf(new Date(2026, 10, 8, 20), "weeks")).toEqual(new Date(2026, 10, 2));
    });
});

describe("clipBarsOf", () => {
    it("keeps the same shape for a version, taller when more changed in the mixer", () => {
        const total = (bars: number[]) => bars.reduce((sum, height) => sum + height, 0);

        expect(clipBarsOf("v1", 2)).toEqual(clipBarsOf("v1", 2));
        expect(total(clipBarsOf("v1", 8))).toBeGreaterThan(total(clipBarsOf("v1", 1)));
        expect(Math.max(...clipBarsOf("v1", 50))).toBeLessThanOrEqual(16);
    });
});
