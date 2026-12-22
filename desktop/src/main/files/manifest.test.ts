import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { manifestSchema } from "./manifest";

interface Example {
    name: string;
    manifest: unknown;
}

// The contract, shared with the backend's own tests.
const { valid, invalid } = JSON.parse(readFileSync(join(__dirname, "../../../../backend/contracts/manifest-v3.examples.json"), "utf8")) as Record<"valid" | "invalid", Example[]>;

describe("the manifest contract", () => {
    it("has examples", () => expect([valid.length, invalid.length].every((count) => count > 5)).toBe(true));
    it.each(valid)("accepts $name", ({ manifest }) => expect(manifestSchema.safeParse(manifest).error).toBeUndefined());
    it.each(invalid)("refuses $name", ({ manifest }) => expect(manifestSchema.safeParse(manifest).success).toBe(false));
});
