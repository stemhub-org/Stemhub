import { describe, expect, it } from "vitest";
import type { ActivityItem } from "@/types/activity";
import { describeActivity, groupActivityByDay } from "./activityText";

const main = { id: "b-main", name: "main", is_deleted: false };
const feat = { id: "b-feat", name: "feature-fast-tempo", is_deleted: false };
const jb = { id: "u1", username: "jb" };

function activity(overrides: Partial<ActivityItem>): ActivityItem {
    return {
        id: "version_saved:v1",
        type: "version_saved",
        occurred_at: "2026-11-08T10:00:00Z",
        actor: null,
        branch: null,
        version: null,
        pull_request: null,
        ...overrides,
    };
}

describe("describeActivity", () => {
    it("describes a saved version with its message and source", () => {
        const text = describeActivity(
            activity({
                actor: jb,
                branch: main,
                version: { id: "v1", message: "Faster hi-hats", source_daw: "FL Studio", source_project_filename: "beat.flp" },
            }),
        );

        expect(text).toEqual({
            title: "jb a enregistré une version sur le mix original",
            detail: "Faster hi-hats",
            meta: "FL Studio · beat.flp",
        });
    });

    it("says someone when the author isn't recorded", () => {
        expect(describeActivity(activity({ branch: main, version: { id: "v1", message: null, source_daw: null, source_project_filename: null } }))).toEqual({
            title: "Quelqu’un a enregistré une version sur le mix original",
            detail: null,
            meta: null,
        });
    });

    it("describes deleted versions and branch events", () => {
        expect(describeActivity(activity({ type: "version_deleted", branch: feat, version: { id: "v1", message: "Old take", source_daw: null, source_project_filename: null } })).title).toBe(
            "Version supprimée dans feature-fast-tempo",
        );
        expect(describeActivity(activity({ type: "branch_created", branch: feat })).title).toBe("Variante feature-fast-tempo créée");
        expect(describeActivity(activity({ type: "branch_deleted", branch: feat })).title).toBe("Variante feature-fast-tempo supprimée");
    });

    it("names who created or deleted a branch, or deleted a version, when it is known", () => {
        const take = { id: "v1", message: "Old take", source_daw: null, source_project_filename: null };

        expect(describeActivity(activity({ type: "version_deleted", actor: jb, branch: feat, version: take })).title).toBe(
            "jb a supprimé une version de feature-fast-tempo",
        );
        expect(describeActivity(activity({ type: "branch_created", actor: jb, branch: feat })).title).toBe("jb a créé la variante feature-fast-tempo");
        expect(describeActivity(activity({ type: "branch_deleted", actor: jb, branch: feat })).title).toBe("jb a supprimé la variante feature-fast-tempo");
    });

    it("describes proposals (pull requests) with their branches", () => {
        const pullRequest = { id: "pr1", title: "Faster tempo", status: "MERGED", source_branch: feat, target_branch: main };

        expect(describeActivity(activity({ type: "pull_request_opened", actor: jb, pull_request: pullRequest }))).toEqual({
            title: "jb a proposé une variante",
            detail: "Faster tempo",
            meta: "feature-fast-tempo → Mix original",
        });
        expect(describeActivity(activity({ type: "pull_request_merged", actor: jb, pull_request: pullRequest })).title).toBe("jb a accepté une proposition");
        expect(describeActivity(activity({ type: "pull_request_closed", actor: jb, pull_request: pullRequest })).title).toBe("jb a refusé une proposition");
    });
});

describe("groupActivityByDay", () => {
    it("groups items under Aujourd’hui, Hier and their date, keeping the order", () => {
        const now = new Date("2026-11-08T18:00:00");
        const items = [
            activity({ id: "a", occurred_at: new Date("2026-11-08T09:00:00").toISOString() }),
            activity({ id: "b", occurred_at: new Date("2026-11-07T22:00:00").toISOString() }),
            activity({ id: "c", occurred_at: new Date("2026-11-02T12:00:00").toISOString() }),
            activity({ id: "d", occurred_at: new Date("2026-11-02T08:00:00").toISOString() }),
        ];

        const groups = groupActivityByDay(items, now);

        expect(groups.map((group) => group.label)).toEqual([
            "Aujourd’hui",
            "Hier",
            new Date("2026-11-02T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }),
        ]);
        expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([["a"], ["b"], ["c", "d"]]);
    });
});
