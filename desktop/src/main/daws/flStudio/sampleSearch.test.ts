import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { comesWithFl, fullPath, isNetworkPath, searchSamples } from "./sampleSearch";

describe("fullPath: a path only counts on the system that wrote it", () => {
    it.each([
        ["darwin", "/Users/me/kick.wav", true],
        ["darwin", "D:\\Music\\kick.wav", false],
        ["darwin", "\\\\NAS\\kick.wav", false],
        ["darwin", "Samples/kick.wav", false],
        ["win32", "D:\\Music\\kick.wav", true],
        ["win32", "d:/Music/kick.wav", true],
        // Never looked at: Windows would send the user's sign-in to whatever computer the project names.
        ["win32", "\\\\NAS\\Samples\\kick.wav", false],
        ["win32", "//NAS/Samples/kick.wav", false],
        ["win32", "\\\\?\\UNC\\NAS\\kick.wav", false],
        ["win32", "/\\NAS\\kick.wav", false],
        // Windows would look for it on the current drive.
        ["win32", "/Users/me/kick.wav", false],
        ["win32", "D:kick.wav", false],
        ["win32", "Samples\\kick.wav", false],
    ] as const)("%s, %s: %s", (platform, path, counts) => {
        expect(fullPath(path, "/docs", platform)).toBe(counts ? path : null);
    });

    it("puts FL's user folder in this computer's documents, whichever system wrote the path", () => {
        const expected = join("/docs", "Image-Line", "FL Studio", "Audio", "a.wav");
        for (const path of ["%FLStudioUserData%\\Audio\\a.wav", "%FLStudioUserData%/Audio/a.wav"]) {
            for (const platform of ["darwin", "win32"] as const) expect(fullPath(path, "/docs", platform)).toBe(expected);
        }
    });

    it("doesn't let a path leave FL's user folder", () => {
        expect(fullPath("%FLStudioUserData%\\..\\..\\Private\\a.wav", "/docs", "darwin")).toBeNull();
    });
});

describe("comesWithFl", () => {
    it.each([
        "D:\\Audio\\FL Studio 21\\Plugins\\Fruity\\Generators\\GMS\\Synth Waves\\Saw.wav",
        "/Volumes/Apps/FL Studio 2026.app/Contents/Resources/FL/Plugins/Fruity/Generators/BassDrum/Noise.wav",
        "%FLStudioFactoryData%/Data/Patches/Kick.wav",
    ])("is true wherever FL is installed: %s", (path) => expect(comesWithFl(path)).toBe(true));

    it.each(["C:\\Users\\me\\Documents\\Image-Line\\FL Studio\\Audio\\a.wav", "/Users/me/Music/FL Studio/kick.wav", "%FLStudioUserData%\\a.wav"])(
        "is false for the user's own samples: %s",
        (path) => expect(comesWithFl(path)).toBe(false),
    );
});

describe("byName", () => {
    it("doesn't cut a macOS name at a backslash", async () => {
        const folder = mkdtempSync(join(tmpdir(), "stemhub-search-"));
        try {
            mkdirSync(join(folder, "x"));
            writeFileSync(join(folder, "x", "b.wav"), "");
            const search = searchSamples(folder, folder);
            expect(await search.byName("/Users/me/a\\b.wav")).toEqual([]);
            expect(await search.byName("D:\\a\\b.wav")).toEqual([join(folder, "x", "b.wav")]);
        } finally {
            rmSync(folder, { recursive: true });
        }
    });
});

it("knows network paths", () => {
    expect(isNetworkPath("\\\\NAS\\kick.wav")).toBe(true);
    expect(isNetworkPath("//NAS/kick.wav")).toBe(true);
    for (const path of ["/Users/me/kick.wav", "D:\\kick.wav"]) expect(isNetworkPath(path)).toBe(false);
});
