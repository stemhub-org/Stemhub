import { describe, expect, it } from "vitest";
import { branchDisplayName, MAIN_BRANCH, MAIN_BRANCH_LABEL, variationCountLabel } from "./branchName";

describe("branchDisplayName", () => {
    it("calls the main branch the Mix original", () => {
        expect(branchDisplayName(MAIN_BRANCH)).toBe(MAIN_BRANCH_LABEL);
        expect(MAIN_BRANCH_LABEL).toBe("Mix original");
    });

    it("keeps every other name as it is", () => {
        expect(branchDisplayName("late-night-idea")).toBe("late-night-idea");
        expect(branchDisplayName("Principale")).toBe("Principale");
    });
});

describe("variationCountLabel", () => {
    it("leaves the Mix original out of the count", () => {
        expect(variationCountLabel(["main"])).toBe("Pas encore de variante");
        expect(variationCountLabel(["main", "late-night-idea"])).toBe("1 variante");
        expect(variationCountLabel(["main", "late-night-idea", "louder-drop"])).toBe("2 variantes");
    });
});
