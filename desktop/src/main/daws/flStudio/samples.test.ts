// The cases tried in FL Studio itself: docs/fl-studio-format.md, "How FL finds a sample that has moved".
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectReadError } from "../daw";
import { correctPaths, readProject } from "./samples";
import { samplePathsIn } from "./samplePaths";
import { flp, pluginEvent, projectWith, versionEvent } from "./testProject";

let root: string;
let folder: string;
let documents: string;
const add = (...path: string[]) => {
    const file = join(root, ...path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, path.join("/"));
    return file;
};

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "stemhub-samples-"));
    folder = join(root, "Song");
    documents = join(root, "Documents");
    mkdirSync(folder);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const read = (...paths: string[]) => readProject({ project: projectWith(...paths), folder, documents });
const only = async (path: string) => (await read(path)).samples[0];

describe("readProject", () => {
    it("gives the version of FL Studio, and the names to show", async () => {
        expect(await read("D:\\Kits\\kick.wav")).toEqual({
            dawVersion: "26.1.7.5421",
            samples: [{ id: "s0", name: "kick.wav", inPlugin: false, state: "missing" }],
        });
    });

    it("takes the project's own path first, even with a copy in the folder", async () => {
        const original = add("Packs", "kick.wav");
        add("Song", "kick.wav");
        expect(await only(original)).toMatchObject({ state: "found", file: original });
    });

    it.each([
        ["beside the project", ["kick.wav"], "/gone/kick.wav"],
        ["in a subfolder", ["Samples", "Collected", "kick.wav"], "/gone/kick.wav"],
        ["in a Backup folder", ["Backup", "kick.wav"], "/gone/kick.wav"],
        ["from a Windows path", ["Samples", "kick.wav"], "D:\\Music\\kick.wav"],
        ["from a relative path", ["Drums", "kick.wav"], "Samples/kick.wav"],
        ["in another case", ["KICK.WAV"], "/gone/kick.wav"],
        ["with accents written another way", ["é.wav".normalize("NFD")], "/gone/é.wav".normalize("NFC")],
    ])("finds a moved sample by its name: %s", async (_case, at, path) => {
        const file = add("Song", ...at);
        expect(await only(path)).toMatchObject({ state: "found", file });
    });

    it("doesn't look in hidden folders or around the project's folder", async () => {
        add("Song", ".hidden", "kick.wav");
        add("Shared", "kick.wav");
        expect(await only("/gone/kick.wav")).toMatchObject({ state: "missing" });
        expect(await only("../Shared/kick.wav")).toMatchObject({ state: "missing" });
    });

    it("among samples with the same name, takes the one whose folders match", async () => {
        add("Song", "Samples", "x", "snare.wav");
        const wanted = add("Song", "Samples", "y", "snare.wav");
        expect(await only("/gone/y/snare.wav")).toMatchObject({ file: wanted });
    });

    it.each([
        "%FLStudioFactoryData%\\Data\\Patches\\Packs\\Kick.wav",
        "%FLStudioData%\\Patches\\Packs\\Kick.wav",
        "C:\\Program Files (x86)\\Image-Line\\FL Studio 20\\Plugins\\Fruity\\Generators\\GMS\\Saw.wav",
        "/Applications/FL Studio 2026.app/Contents/Resources/FL/Plugins/Fruity/Saw.wav",
    ])("knows the samples that come with FL Studio: %s", async (path) => {
        expect(await only(path)).toMatchObject({ state: "included" });
    });

    it("tells samples on the network from missing ones, and still looks for them by name", async () => {
        const path = "\\\\NAS\\Kits\\kick.wav";
        expect(await only(path)).toMatchObject({ state: "network" });
        const file = add("Song", "kick.wav");
        expect(await only(path)).toMatchObject({ state: "found", file });
    });

    it("gives names a saved version accepts", async () => {
        expect(await only("/Users/me/take 12:00\\b.wav")).toMatchObject({ name: "take 12_00_b.wav" });
        const long = (await only(`/Users/me/${"long".repeat(100)}.wav`))!.name;
        expect(long).toHaveLength(255);
        expect(long.endsWith(".wav")).toBe(true);
        // Never half of a character, which the server refuses.
        const cut = (await only(`/Users/me/a${"\u{1F941}".repeat(150)}ab.wav`))!.name;
        expect(cut).toMatch(/^_\u{1F941}+ab\.wav$/u);
    });

    it("finds samples in FL Studio's user folder", async () => {
        const file = add("Documents", "Image-Line", "FL Studio", "Audio", "Recorded", "voice.wav");
        expect(await only("%FLStudioUserData%\\Audio\\Recorded\\voice.wav")).toMatchObject({ state: "found", file });
    });

    it("never takes a file that isn't a sample, whatever the project says", async () => {
        const secret = add("Private", "passwords.txt");
        expect(await only(secret)).toMatchObject({ state: "missing" });
        mkdirSync(join(root, "folder.wav"));
        expect(await only(join(root, "folder.wav"))).toMatchObject({ state: "missing" });
    });

    it("says when the project can't be read", async () => {
        await expect(readProject({ project: Buffer.from("not a project"), folder, documents })).rejects.toThrow(ProjectReadError);
    });
});

describe("correctPaths", () => {
    const correct = (project: Uint8Array, kept: Record<string, string>) =>
        correctPaths({ project, folder, mainPath: "Song.flp", finalFolder: "/final/Song", documents, kept: new Map(Object.entries(kept)) });
    const pathsOf = (project: Uint8Array) => samplePathsIn(project).map(({ path }) => path);
    const final = (...path: string[]) => join("/final/Song", ...path);

    it("leaves the project as it is when FL finds every sample by itself", async () => {
        add("Song", "Samples", "Collected", "kick.wav");
        const project = projectWith("/gone/kick.wav");
        expect(await correct(project, { s0: "Samples/Collected/kick.wav" })).toEqual({ project, uncorrected: [] });
    });

    it("gives full paths to samples with the same name", async () => {
        add("Song", "x", "snare.wav");
        add("Song", "y", "snare.wav");
        const { project } = await correct(projectWith("/gone/x/snare.wav", "/gone/y/snare.wav"), { s0: "x/snare.wav", s1: "y/snare.wav" });
        expect(pathsOf(project)).toEqual([final("x", "snare.wav"), final("y", "snare.wav")]);
    });

    it("gives its path to a sample that was renamed to be saved", async () => {
        add("Song", "Samples", "what_.wav");
        const { project } = await correct(projectWith("/gone/what?.wav"), { s0: "Samples/what_.wav" });
        expect(pathsOf(project)).toEqual([final("Samples", "what_.wav")]);
    });

    it("leaves FL the original when it is the same, and points to the copy when it has changed since", async () => {
        const original = add("Packs", "kick.wav");
        const copy = add("Song", "Samples", "kick.wav");
        writeFileSync(copy, "the same");
        writeFileSync(original, "the same");
        expect(pathsOf((await correct(projectWith(original), { s0: "Samples/kick.wav" })).project)).toEqual([original]);
        for (const changed of ["not same", "another length"]) {
            writeFileSync(original, changed);
            expect(pathsOf((await correct(projectWith(original), { s0: "Samples/kick.wav" })).project)).toEqual([final("Samples", "kick.wav")]);
        }
    });

    it("doesn't wait for a network drive: the sample gets its new path", async () => {
        add("Song", "Samples", "kick.wav");
        const { project } = await correct(projectWith("\\\\NAS\\Kits\\kick.wav"), { s0: "Samples/kick.wav" });
        expect(pathsOf(project)).toEqual([final("Samples", "kick.wav")]);
    });

    it("points to the copy when the original can't be read", async () => {
        const original = add("Packs", "kick.wav");
        writeFileSync(add("Song", "Samples", "kick.wav"), "Packs/kick.wav");
        chmodSync(original, 0);
        const { project } = await correct(projectWith(original), { s0: "Samples/kick.wav" });
        // Windows has no such permission: the original is read, and is the same.
        expect(pathsOf(project)).toEqual([process.platform === "win32" ? original : final("Samples", "kick.wav")]);
    });

    it("only counts on FL to look around the project file", async () => {
        add("Song", "Samples", "kick.wav");
        add("Song", "Project", "Drums", "hat.wav");
        const { project } = await correctPaths({
            project: projectWith("/gone/kick.wav", "/gone/hat.wav"), folder, mainPath: "Project/Song.flp", finalFolder: "/final/Song", documents,
            kept: new Map([["s0", "Samples/kick.wav"], ["s1", "Project/Drums/hat.wav"]]),
        });
        expect(pathsOf(project)).toEqual([final("Samples", "kick.wav"), "/gone/hat.wav"]);
    });

    it("says which samples inside plugins may not open, as their paths can't be corrected", async () => {
        const original = add("Packs", "hat.wav");
        writeFileSync(add("Song", "Samples", "hat.wav"), "Packs/hat.wav");
        add("Song", "Samples", "clap.wav");
        const project = flp([versionEvent(), pluginEvent(`${original}\0`, "/Users/gone/clap.wav\0")]);
        const corrected = await correct(project, { p0: "Samples/hat.wav", p1: "Samples/clap.wav" });
        expect(corrected).toEqual({ project, uncorrected: ["p1"] });
    });

    it("refuses a sample the project doesn't have, or a path outside its folder", async () => {
        add("outside.wav");
        await expect(correct(projectWith("/a.wav"), { s7: "a.wav" })).rejects.toThrow("s7");
        await expect(correct(projectWith("/outside.wav"), { s0: "../outside.wav" })).rejects.toThrow("outside");
    });
});
