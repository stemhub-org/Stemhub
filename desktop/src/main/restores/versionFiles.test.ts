import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { manifestPathSchema } from "../files/manifest";
import { readVersionFiles } from "./versionFiles";

const file = (path: string, digit = "a", key = "path") => ({ sha256: digit.repeat(64), size_bytes: 3, [key]: path });
const v2 = (assets: unknown[], project = file("Song.flp", "f")) => ({ manifest_version: 2, source_daw: "FL Studio", source_project_filename: "Song.flp", project_file: project, assets });
const assetPaths = (stored: unknown) => readVersionFiles(stored).assets.map(({ path }) => path);

describe("readVersionFiles", () => {
    it("reads every version the app can save", () => {
        const { valid } = JSON.parse(readFileSync(join(__dirname, "../../../../backend/contracts/manifest-v3.examples.json"), "utf8")) as { valid: { manifest: { main_path: string; assets: unknown[] } }[] };
        for (const { manifest } of valid) {
            const files = readVersionFiles(manifest);
            expect(files).toMatchObject({ mainPath: manifest.main_path, assets: manifest.assets, savedNames: null });
        }
    });

    it("reads the plugin's versions", () => {
        const files = readVersionFiles(v2([file("Samples/kick.wav")]));
        expect(files).toMatchObject({ daw: { name: "FL Studio", version: null }, mainPath: "Song.flp", references: [] });
        expect(files.assets).toEqual([file("Samples/kick.wav")]);
        const v1 = { project_file: file("Song.flp", "F", "filename"), tracks: [{ ...file("Drums/kick.wav", "a", "filename"), name: "kick", bpm: null }] };
        for (const stored of [v1, { manifest_version: 1, ...v1 }]) {
            expect(readVersionFiles(stored)).toMatchObject({ daw: { name: null }, projectFiles: [file("Song.flp", "f")], assets: [file("Drums/kick.wav")] });
        }
    });

    it("gives the plugin's files paths that work here, and remembers their names", () => {
        const files = readVersionFiles(v2([file("what?.wav"), file("a/kick.wav", "b"), file("a/KICK.wav", "c"), file("a/kick.wav", "b")]));
        expect([...files.savedNames!]).toEqual([["Song.flp", "Song.flp"], ["what_.wav", "what?.wav"], ["a/kick.wav", "kick.wav"], ["a/KICK 2.wav", "KICK.wav"]]);
        expect(files.assets).toHaveLength(3);
    });

    it("never gives a path out of the folder", () => {
        for (const path of ["../x.wav", "a/../../x.wav", "/etc/x.wav", "C:\\x.wav", "..\\x.wav", "a//./x.wav", "..", "/"]) {
            const [safe] = assetPaths(v2([file(path)]));
            expect(manifestPathSchema.safeParse(safe).success, `${path} → ${safe}`).toBe(true);
        }
    });

    it("refuses files named like the app's own, and lists longer than a version", () => {
        for (const path of [".stemhub-partial", ".STEMHUB-restored", "a/.stemhub-restored/x.wav"])
            expect(() => readVersionFiles(v2([file(path)]))).toThrow(expect.objectContaining({ kind: "no_files" }));
        expect(() => readVersionFiles(v2(Array.from({ length: 1001 }, () => file("a.wav"))))).toThrow(expect.objectContaining({ kind: "no_files" }));
    });

    it("says what to do with a version it can't read", () => {
        expect(() => readVersionFiles({ manifest_version: 4 })).toThrow(expect.objectContaining({ kind: "app_too_old" }));
        const v3 = { manifest_version: 3, daw: { name: "FL Studio" }, main_path: "../a.flp", project_files: [file("../a.flp")], assets: [], references: [] };
        for (const stored of [null, undefined, "text", {}, [], v3, v2([{ path: "a.wav" }]), v2([], { ...file("Song.flp"), sha256: "short" }), { manifest_version: "2" }])
            expect(() => readVersionFiles(stored)).toThrow(expect.objectContaining({ kind: "no_files" }));
    });
});
