import { beforeEach, describe, expect, it } from "vitest";
import type { ActivityItem, ActivityType } from "@/types/activity";
import { forgetLastSession, lastSessionAt, rememberSession, sessionStart, startOfWeek, timelineLanes, weekRecap } from "./session";

function item(type: ActivityType, occurredAt: string): ActivityItem {
    return { id: `${type}:${occurredAt}`, type, occurred_at: occurredAt, actor: null, branch: null, version: null, pull_request: null };
}

const now = new Date("2026-12-10T15:00:00");

describe("last session", () => {
    beforeEach(() => localStorage.clear());

    it("remembers the last visit, and forgets it", () => {
        expect(lastSessionAt()).toBeNull();

        rememberSession(now);
        expect(lastSessionAt()?.getTime()).toBe(now.getTime());

        forgetLastSession();
        expect(lastSessionAt()).toBeNull();
    });

    it("starts the timeline at the last visit, between 12 hours and 7 days ago", () => {
        expect(sessionStart(new Date("2026-12-09T18:30:00"), now)).toEqual(new Date("2026-12-09T18:30:00"));
        expect(sessionStart(new Date("2026-12-10T14:00:00"), now)).toEqual(new Date("2026-12-10T03:00:00"));
        expect(sessionStart(new Date("2026-10-01T10:00:00"), now)).toEqual(new Date("2026-12-03T15:00:00"));
        expect(sessionStart(null, now)).toEqual(new Date("2026-12-03T15:00:00"));
    });
});

describe("startOfWeek", () => {
    it("goes back to Monday midnight", () => {
        expect(startOfWeek(now)).toEqual(new Date("2026-12-07T00:00:00"));
        expect(startOfWeek(new Date("2026-12-13T23:00:00"))).toEqual(new Date("2026-12-07T00:00:00"));
    });
});

describe("weekRecap", () => {
    it("counts versions, accepted proposals, new branches and the projects that moved", () => {
        const recap = weekRecap(
            [
                { projectId: "a", items: [item("version_saved", "2026-12-09T10:00:00"), item("pull_request_merged", "2026-12-08T10:00:00"), item("version_saved", "2026-12-01T10:00:00")] },
                { projectId: "b", items: [item("branch_created", "2026-12-10T09:00:00")] },
                { projectId: "c", items: [item("version_saved", "2026-11-30T10:00:00")] },
            ],
            startOfWeek(now)
        );

        expect(recap).toEqual({ versions: 1, projects: 2, accepted: 1, branches: 1 });
    });
});

describe("timelineLanes", () => {
    it("keeps the projects that moved, the most recent first, oldest event first in each", () => {
        const lanes = timelineLanes(
            [
                { projectId: "a", items: [item("version_saved", "2026-12-10T09:00:00"), item("version_deleted", "2026-12-10T10:00:00")] },
                { projectId: "b", items: [item("version_saved", "2026-12-10T14:00:00"), item("branch_created", "2026-12-10T11:00:00")] },
                { projectId: "c", items: [item("version_saved", "2026-12-01T10:00:00")] },
            ],
            new Date("2026-12-09T18:00:00"),
            6
        );

        expect(lanes.map((lane) => lane.projectId)).toEqual(["b", "a"]);
        expect(lanes[0].items.map((entry) => entry.type)).toEqual(["branch_created", "version_saved"]);
        expect(lanes[1].items).toHaveLength(1);
    });
});
