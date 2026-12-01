import { describe, expect, it } from "vitest";
import { contributionWeeks, monthLabelsOf, weeksSince } from "./ContributionActivity";

describe("contributionWeeks", () => {
    it("starts each week on Sunday and keeps the real weekday of every day", () => {
        // 2026-11-04 is a Wednesday
        const weeks = contributionWeeks([
            { date: "2026-11-04", count: 1 },
            { date: "2026-11-05", count: 0 },
        ]);

        expect(weeks[0].slice(0, 3)).toEqual([null, null, null]);
        expect(weeks[0][3]?.date.getUTCDay()).toBe(3);
        expect(weeks[0][4]?.count).toBe(0);
    });

    it("shades days in five levels against the busiest one", () => {
        const days = [0, 1, 2, 3, 4].map((count, index) => ({ date: `2026-11-0${index + 1}`, count }));

        const levels = contributionWeeks(days).flat().filter(Boolean).map((day) => day?.level);

        expect(levels).toEqual([0, 1, 2, 3, 4]);
    });

    it("labels each month on the week it starts, and skips a cut-off first month", () => {
        // 8 weeks from Sunday 2026-05-24: a cut-off May, then June and July
        const days = Array.from({ length: 8 * 7 }, (_, index) => ({
            date: new Date(Date.UTC(2026, 4, 24 + index)).toISOString().slice(0, 10),
            count: 0,
        }));

        const labels = monthLabelsOf(contributionWeeks(days, 8)).filter(Boolean);

        expect(labels).toEqual(["Jun", "Jul"]);
    });
});

describe("weeksSince", () => {
    const now = new Date("2026-11-29T12:00:00Z");

    it("grows with the project, between 12 and 26 weeks", () => {
        expect(weeksSince("2026-11-20T00:00:00Z", now)).toBe(12);
        expect(weeksSince("2026-07-01T00:00:00Z", now)).toBe(23);
        expect(weeksSince("2024-01-01T00:00:00Z", now)).toBe(26);
        expect(weeksSince(undefined, now)).toBe(26);
    });
});
