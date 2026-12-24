import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppRelease } from "@/lib/appRelease";
import DownloadPage from "./page";

const latestAppRelease = vi.hoisted(() => vi.fn<() => Promise<AppRelease>>());
vi.mock("@/lib/appRelease", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/appRelease")>()), latestAppRelease }));

const published: AppRelease = {
    status: "published",
    version: "0.1.0",
    mac: { url: "https://github.com/app.dmg", size: 200 * 1024 ** 2 },
    windows: { url: "https://github.com/app.exe", size: 100 * 1024 ** 2 },
};
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";

const renderPage = async (release: AppRelease) => {
    latestAppRelease.mockResolvedValue(release);
    render(await DownloadPage());
};
const downloads = () => screen.getAllByRole("link", { name: /Télécharger pour/ }).map((link) => link.getAttribute("href"));

let userAgent = MAC;
let maxTouchPoints = 0;
beforeEach(() => {
    maxTouchPoints = 0;
    vi.spyOn(navigator, "userAgent", "get").mockImplementation(() => userAgent);
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, get: () => maxTouchPoints });
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("download page", () => {
    it.each([
        ["macOS", MAC, ["https://github.com/app.dmg", "https://github.com/app.exe"]],
        ["Windows", WINDOWS, ["https://github.com/app.exe", "https://github.com/app.dmg"]],
    ])("puts the installer for %s first on that system", async (_, agent, expected) => {
        userAgent = agent;
        await renderPage(published);

        expect(downloads()).toEqual(expected);
        expect(screen.getByText(/Ouvrir quand même/)).toBeTruthy();
        expect(screen.getByText(/Exécuter quand même/)).toBeTruthy();
    });

    it("doesn't take an iPad for a Mac", async () => {
        userAgent = MAC;
        maxTouchPoints = 5;
        await renderPage(published);

        expect(screen.getByRole("link", { name: /macOS/ }).className).not.toContain("bg-primary");
    });

    it("only shows the systems that have an installer", async () => {
        await renderPage({ ...published, mac: null });

        expect(downloads()).toEqual(["https://github.com/app.exe"]);
        expect(screen.queryByText(/Ouvrir quand même/)).toBeNull();
    });

    it("leads to the beta before the first release", async () => {
        await renderPage({ status: "none" });

        expect(screen.getByRole("link", { name: "Rejoindre la bêta" }).getAttribute("href")).toBe("/beta");
        expect(screen.queryByRole("link", { name: /Télécharger/ })).toBeNull();
    });

    it("asks to come back when the release can't be read, without sending to GitHub", async () => {
        await renderPage({ status: "unknown" });

        expect(screen.getByRole("status").textContent).toContain("Réessaie dans quelques minutes");
        expect(screen.queryByRole("link", { name: /GitHub/ })).toBeNull();
    });

    it("fails a refresh of the live site rather than losing the installers", async () => {
        vi.stubEnv("NODE_ENV", "production");
        await expect(renderPage({ status: "unknown" })).rejects.toThrow(/latest release/);

        vi.stubEnv("NEXT_PHASE", "phase-production-build");
        await renderPage({ status: "unknown" });
        expect(screen.getByRole("status")).toBeTruthy();
    });
});
