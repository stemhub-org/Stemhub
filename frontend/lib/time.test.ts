import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTimeAgo } from "./time";

const now = new Date("2026-11-08T12:00:00Z");

describe("formatTimeAgo", () => {
    it("says just now under a minute", () => {
        expect(formatTimeAgo("2026-11-08T11:59:30Z", now)).toBe("à l’instant");
    });

    it("counts minutes, hours and days", () => {
        expect(formatTimeAgo("2026-11-08T11:15:00Z", now)).toBe("il y a 45\u00a0min");
        expect(formatTimeAgo("2026-11-08T07:00:00Z", now)).toBe("il y a 5\u00a0h");
        expect(formatTimeAgo("2026-11-05T12:00:00Z", now)).toBe("il y a 3\u00a0j");
    });

    it("falls back to the date after a week", () => {
        expect(formatTimeAgo("2026-10-01T12:00:00Z", now)).toBe("01/10/2026");
    });

    it("treats future dates (clock skew) as just now", () => {
        expect(formatTimeAgo("2026-11-08T12:05:00Z", now)).toBe("à l’instant");
    });
});

describe("formatDate", () => {
    it("writes the day first, as in France", () => {
        expect(formatDate("2026-03-09T12:00:00Z")).toBe("09/03/2026");
        expect(formatDateTime("2026-03-09T12:00:00Z")).toMatch(/^09\/03\/2026 à \d\d:\d\d$/);
    });
});
