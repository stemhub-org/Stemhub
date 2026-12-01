import { beforeEach, describe, expect, it } from "vitest";
import { forgetRecentProjects, recentProjectIds, rememberProject } from "./recentProjects";

describe("recent projects", () => {
    beforeEach(() => localStorage.clear());

    it("keeps the last opened first, without duplicates", () => {
        rememberProject("a");
        rememberProject("b");
        rememberProject("a");

        expect(recentProjectIds()).toEqual(["a", "b"]);
    });

    it("keeps only the last ten", () => {
        for (let i = 0; i < 12; i++) rememberProject(`p${i}`);

        expect(recentProjectIds()).toHaveLength(10);
        expect(recentProjectIds()[0]).toBe("p11");
    });

    it("ignores broken data and can be forgotten", () => {
        localStorage.setItem("stemhub.recent-projects", "not json");
        expect(recentProjectIds()).toEqual([]);

        rememberProject("a");
        forgetRecentProjects();
        expect(recentProjectIds()).toEqual([]);
    });
});
