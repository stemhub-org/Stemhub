import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { latestAppRelease } from "./appRelease";

const FILES = "https://github.com/stemhub-org/stemhub-desktop/releases/download/v0.1.0/";
const asset = (name: string, url = FILES + name) => ({ name, size: 1000, browser_download_url: url });
const release = (assets: unknown[]) => ({ tag_name: "v0.1.0", assets });

function answer(body: unknown, status = 200) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("latestAppRelease", () => {
    it("finds each system's installer among the release's files", async () => {
        answer(release(["StemHub-0.1.0.dmg.blockmap", "latest.yml", "StemHub-Setup-0.1.0.exe", "StemHub-0.1.0.dmg"].map((name) => asset(name))));

        expect(await latestAppRelease()).toEqual({
            status: "published",
            version: "0.1.0",
            mac: { url: `${FILES}StemHub-0.1.0.dmg`, size: 1000 },
            windows: { url: `${FILES}StemHub-Setup-0.1.0.exe`, size: 1000 },
        });
    });

    it("keeps the one installer there is", async () => {
        answer(release([asset("StemHub-Setup-0.1.0.exe")]));

        expect(await latestAppRelease()).toMatchObject({ status: "published", mac: null });
    });

    it("says there is none before the first release, or without an installer", async () => {
        answer({ message: "Not Found" }, 404);
        expect(await latestAppRelease()).toEqual({ status: "none" });

        answer(release([asset("latest.yml")]));
        expect(await latestAppRelease()).toEqual({ status: "none" });
    });

    it("never offers a file from elsewhere", async () => {
        answer(release([asset("StemHub.dmg", "https://example.com/StemHub.dmg")]));

        expect(await latestAppRelease()).toEqual({ status: "none" });
    });

    it.each([
        ["a refusal", { message: "rate limit" }, 403],
        ["an unexpected answer", ["?"], 200],
    ])("doesn't claim there is none after %s", async (_, body, status) => {
        answer(body, status);

        expect(await latestAppRelease()).toEqual({ status: "unknown" });
    });

    it("doesn't fail when GitHub can't be reached", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));

        expect(await latestAppRelease()).toEqual({ status: "unknown" });
    });
});
