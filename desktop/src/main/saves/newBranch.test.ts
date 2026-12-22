import { describe, expect, it } from "vitest";
import type { Branch } from "../api/schemas";
import { newBranchName } from "./newBranch";
import type { Save } from "./store";

describe("newBranchName", () => {
    const save = { branch_id: "b", created_at: new Date(2026, 11, 2, 9, 5).toISOString() } as Save;
    const branch = (id: string, name: string) => ({ id, name }) as Branch;

    it("says where the save comes from and when, and is never one already used", () => {
        expect(newBranchName(save, [branch("b", "drums")], [])).toBe("drums 2026-12-02 09.05");
        expect(newBranchName(save, [branch("b", "drums"), branch("c", "drums 2026-12-02 09.05")], ["drums 2026-12-02 09.05 (2)"])).toBe("drums 2026-12-02 09.05 (3)");
        expect(newBranchName(save, [branch("b", "drums 2026-11-30 10.00 (2)")], [])).toBe("drums 2026-12-02 09.05");
        expect(newBranchName(save, [branch("b", "x".repeat(255))], []).length).toBeLessThan(255);
    });
});
