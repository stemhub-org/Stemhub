import { describe, expect, it } from "vitest";
import { categoryLabel } from "./categories";

describe("categoryLabel", () => {
    it("translates the API's categories and keeps the unknown ones", () => {
        expect(categoryLabel("Electronic")).toBe("Électronique");
        expect(categoryLabel("House")).toBe("House");
        expect(categoryLabel(null)).toBe("Général");
    });
});
