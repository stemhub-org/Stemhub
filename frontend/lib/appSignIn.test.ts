import { describe, expect, it, vi } from "vitest";
import { homeAfterSignIn, isAppChallenge, rememberAppSignIn } from "./appSignIn";

const CHALLENGE = "Ab-_".repeat(10) + "xyz";

describe("signing the desktop app in", () => {
    it("knows a challenge from anything else", () => {
        expect(isAppChallenge(CHALLENGE)).toBe(true);
        for (const other of [null, "", CHALLENGE.slice(1), `${CHALLENGE}a`, `${CHALLENGE.slice(1)}/`, `${CHALLENGE}\n`]) expect(isAppChallenge(other)).toBe(false);
    });

    it("leads back to the app's page once, then to the dashboard", () => {
        expect(homeAfterSignIn()).toBe("/dashboard");
        rememberAppSignIn(CHALLENGE);
        expect(homeAfterSignIn()).toBe(`/auth/app?challenge=${CHALLENGE}`);
        expect(homeAfterSignIn()).toBe("/dashboard");
    });

    it("forgets an app that no longer waits, and what isn't a challenge", () => {
        const now = Date.now();
        rememberAppSignIn(CHALLENGE);
        vi.spyOn(Date, "now").mockReturnValue(now + 11 * 60 * 1000);
        expect(homeAfterSignIn()).toBe("/dashboard");
        rememberAppSignIn("x&next=https://evil.example");
        expect(homeAfterSignIn()).toBe("/dashboard");
    });
});
