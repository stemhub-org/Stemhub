import { describe, expect, it } from "vitest";
import { branchDisplayName, MAIN_BRANCH, MAIN_BRANCH_LABEL, variationCountLabel } from "./branchName";

describe("branchDisplayName", () => {
    it("calls the main branch the Original Mix", () => {
        expect(branchDisplayName(MAIN_BRANCH)).toBe(MAIN_BRANCH_LABEL);
        expect(MAIN_BRANCH_LABEL).toBe("Original Mix");
    });

    it("keeps every other name as it is", () => {
        expect(branchDisplayName("late-night-idea")).toBe("late-night-idea");
        expect(branchDisplayName("Main")).toBe("Main");
    });
});

describe("variationCountLabel", () => {
    it("leaves the Original Mix out of the count", () => {
        expect(variationCountLabel(["main"])).toBe("No variations yet");
        expect(variationCountLabel(["main", "late-night-idea"])).toBe("1 variation");
        expect(variationCountLabel(["main", "late-night-idea", "louder-drop"])).toBe("2 variations");
    });
});
