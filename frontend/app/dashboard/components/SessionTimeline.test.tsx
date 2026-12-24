import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ActivityItem } from "@/types/activity";
import { SessionTimeline } from "./SessionTimeline";

const since = new Date("2026-12-09T18:30:00");
const now = new Date("2026-12-10T15:00:00");
const names = new Map([["p1", "Night Drive"]]);

const saved: ActivityItem = {
    id: "version_saved:v1",
    type: "version_saved",
    occurred_at: "2026-12-10T14:32:00",
    actor: { id: "u2", username: "mika.wav" },
    branch: { id: "b1", name: "main", is_deleted: false },
    version: null,
    pull_request: null,
};

describe("SessionTimeline", () => {
    it("puts each project on its lane, with what happened and when", () => {
        render(<SessionTimeline lanes={[{ projectId: "p1", items: [saved] }]} projectNames={names} since={since} now={now} />);

        const lane = screen.getByRole("list", { name: "Night Drive" });
        expect(lane.textContent).toContain("14:32 · mika.wav a enregistré une version sur le mix original");
        expect(screen.getByRole("link", { name: /Night Drive/ }).getAttribute("href")).toBe("/projects?id=p1");
        expect(screen.getByText("Left · 18:30")).toBeTruthy();
        expect(screen.getByText("MW")).toBeTruthy();
    });

    it("says what to do when nothing moved", () => {
        render(<SessionTimeline lanes={[]} projectNames={names} since={since} now={now} />);

        expect(screen.getByText(/Nothing moved since then/)).toBeTruthy();
        expect(screen.queryByRole("list", { name: "Night Drive" })).toBeNull();
    });
});
