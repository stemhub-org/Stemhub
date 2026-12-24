import { expect, it } from "vitest";
import { forgetLastSession } from "./session";

it("forgets the last visit an earlier version kept", () => {
    localStorage.setItem("stemhub.last-session", "2026-12-10T15:00:00.000Z");

    forgetLastSession();

    expect(localStorage.getItem("stemhub.last-session")).toBeNull();
});
