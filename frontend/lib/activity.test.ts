import { describe, expect, it } from "vitest";
import { toLevels, weeklyTotals } from "./activity";

const days = (counts: number[]) => counts.map((count, index) => ({ date: `2026-01-${index + 1}`, count }));

describe("toLevels", () => {
    it("scales counts to 0-3 against the busiest step", () => {
        expect(toLevels([0, 1, 2, 4])).toEqual([0, 1, 2, 3]);
    });

    it("keeps everything off when nothing happened", () => {
        expect(toLevels([0, 0])).toEqual([0, 0]);
    });
});

describe("weeklyTotals", () => {
    it("adds up the projects and groups the days by week, oldest first", () => {
        const a = days([1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1]);
        const b = days([0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0]);

        expect(weeklyTotals([a, b], 2)).toEqual([4, 3]);
    });

    it("aligns shorter histories on the most recent day", () => {
        expect(weeklyTotals([days([5])], 2)).toEqual([0, 5]);
    });
});
