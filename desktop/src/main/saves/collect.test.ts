import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectReadError, type DawModule, type ProjectSample } from "../daws";
import { collect, RESTORED_COPY_MARKER } from "./collect";

let root: string;
let folder: string;
const add = (...path: string[]) => {
    const file = join(root, ...path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, path.join("/"));
    return file;
};

beforeEach(() => {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-collect-")));
    folder = join(root, "Song");
    add("Song", "Song.daw");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const sample = (id: string, file: string | "missing" | "network" | "included", name = basename(file)): ProjectSample =>
    file === "missing" || file === "network" || file === "included" ? { id, name, inPlugin: false, state: file } : { id, name, inPlugin: false, state: "found", file };

const daw = (samples: ProjectSample[] | Error | null): DawModule => ({
    name: "Some DAW",
    projectExtensions: [".daw"],
    backupFolders: ["backup"],
    defaultFolders: (documents) => [join(documents, "Projects")],
    samples: samples && {
        readProject: async () => {
            if (samples instanceof Error) throw samples;
            return { dawVersion: "1.2", samples };
        },
        correctPaths: () => Promise.reject(new Error("not used")),
    },
});
const run = (samples: ProjectSample[] | Error | null, projectFile = join(folder, "Song.daw")) =>
    collect({ projectFile, projectCopy: join(folder, "Song.daw"), daw: daw(samples), documents: join(root, "Documents") });
const paths = (collected: Awaited<ReturnType<typeof run>>) => collected.files.map(({ path }) => path);

describe("collect", () => {
    it("takes the audio and MIDI files around the project, sorted", async () => {
        add("Song", "Samples", "x", "kick.WAV");
        add("Song", "lead.mid");
        add("Song", "notes.txt");
        add("Song", "Song_2.daw");
        const collected = await run([]);
        expect(paths(collected)).toEqual(["Samples/x/kick.WAV", "lead.mid"]);
        expect(collected).toMatchObject({ mainPath: "Song.daw", dawVersion: "1.2", wholeFolder: true, references: [], unsaved: [] });
        expect(collected.files[1]).toEqual({ source: join(folder, "lead.mid"), path: "lead.mid", outside: false });
    });

    it("leaves out hidden files, backups, restored copies and projects of their own", async () => {
        add("Song", "._kick.wav");
        add("Song", ".hidden", "kick.wav");
        add("Song", "BACKUP", "kick.wav");
        add("Song", "Copy", RESTORED_COPY_MARKER);
        add("Song", "Copy", "deep", "kick.wav");
        add("Song", "Other song", "Other.daw");
        add("Song", "Other song", "kick.wav");
        expect(paths(await run([]))).toEqual([]);
        // Without reading the project, there is no telling that it doesn't use them.
        expect(paths(await run(null))).toEqual(["Other song/kick.wav"]);
    });

    it("saves a project opened from a restored copy", async () => {
        add("Song", RESTORED_COPY_MARKER);
        add("Song", "kick.wav");
        expect(paths(await run([]))).toEqual(["kick.wav"]);
    });

    it("takes the samples used from elsewhere, and says where each one is", async () => {
        const inFolder = add("Song", "Backup", "hat.wav");
        const kick = add("Packs", "a", "kick.wav");
        const otherKick = add("Packs", "b", "kick.wav");
        const collected = await run([sample("s0", inFolder), sample("s1", kick), sample("s2", otherKick), sample("s3", kick), sample("s4", "included")]);
        expect(collected.files).toEqual([
            { source: inFolder, path: "Backup/hat.wav", outside: false },
            { source: kick, path: "Samples/Collected/kick.wav", outside: true },
            { source: otherKick, path: "Samples/Collected/kick 2.wav", outside: true },
        ]);
        expect(collected.references).toEqual([
            { id: "s0", name: "hat.wav", path: "Backup/hat.wav" },
            { id: "s1", name: "kick.wav", path: "Samples/Collected/kick.wav" },
            { id: "s2", name: "kick.wav", path: "Samples/Collected/kick 2.wav" },
            { id: "s3", name: "kick.wav", path: "Samples/Collected/kick.wav" },
        ]);
    });

    it("says which samples it can't take", async () => {
        const collected = await run([sample("s0", "missing", "a.wav"), sample("s1", "network", "b.wav")]);
        expect(collected.unsaved).toEqual([{ name: "a.wav", reason: "missing" }, { name: "b.wav", reason: "network" }]);
        expect(collected.references.map(({ path }) => path)).toEqual([null, null]);
    });

    it("takes a linked file once, from where it really is", async () => {
        const real = add("Packs", "kick.wav");
        symlinkSync(real, join(folder, "link.wav"));
        const collected = await run([sample("s0", join(folder, "link.wav"))]);
        expect(collected.files).toEqual([{ source: real, path: "link.wav", outside: true }]);
        expect(collected.references).toMatchObject([{ path: "link.wav" }]);
    });

    it("says which links lead nowhere", async () => {
        for (const name of ["broken.wav", "Samples", "notes.txt"]) symlinkSync(join(root, "unplugged", name), join(folder, name));
        const { files, unsaved } = await run([]);
        expect(files).toEqual([]);
        expect(unsaved.toSorted((a, b) => (a.name < b.name ? -1 : 1))).toEqual([{ name: "Samples", reason: "missing" }, { name: "broken.wav", reason: "missing" }]);
    });

    it("never takes another kind of file for a sample", async () => {
        const secret = add("private", "id_rsa");
        symlinkSync(secret, join(folder, "loop.wav"));
        expect(await run([])).toMatchObject({ files: [], unsaved: [{ name: "loop.wav", reason: "unreadable" }] });
        symlinkSync(secret, join(root, "used.wav"));
        const collected = await run([sample("s0", join(root, "used.wav"))]);
        expect(collected.files).toEqual([]);
        expect(collected.references).toEqual([{ id: "s0", name: "used.wav", path: null }]);
    });

    it("only takes the samples used when the folder isn't the project's own", async () => {
        const projectFile = add("Documents", "Projects", "Song.daw");
        add("Documents", "Projects", "other.wav");
        const used = add("Documents", "Projects", "used.wav");
        const collected = await run([sample("s0", used)], projectFile);
        expect(paths(collected)).toEqual(["used.wav"]);
        expect(collected.wholeFolder).toBe(false);
        expect(paths(await run(null, projectFile))).toEqual(["other.wav", "used.wav"]);
    });

    it("only takes the samples used from a folder holding everything, or a folder around it", async () => {
        add("Downloads", "other.wav");
        const projectFile = add("Downloads", "Song.daw");
        const request = { projectCopy: join(folder, "Song.daw"), daw: daw([]), documents: join(root, "Documents"), sharedFolders: [join(root, "Downloads")] };
        expect((await collect({ ...request, projectFile })).files).toEqual([]);
        expect((await collect({ ...request, projectFile: add("Song.daw") })).wholeFolder).toBe(false);
        expect((await collect({ ...request, projectFile: join(folder, "Song.daw") })).wholeFolder).toBe(true);
    });

    it("counts the samples from elsewhere too", async () => {
        const files = Array.from({ length: 999 }, (_, index) => add("Song", `${index}.wav`));
        const kick = add("Packs", "kick.wav");
        expect((await run([sample("s0", files[0]!)])).files).toHaveLength(999);
        expect(paths(await run([sample("s0", files[0]!), sample("s1", kick)]))).toEqual(["0.wav", "Samples/Collected/kick.wav"]);
        const all = files.map((file, index) => sample(`s${index}`, file));
        await expect(run([...all, sample("x", kick)])).rejects.toMatchObject({ kind: "too_many_files" });
    });

    it("doesn't follow more samples than a version can name", async () => {
        const many = Array.from({ length: 2001 }, (_, index) => sample(`s${index}`, "missing", "a.wav"));
        expect(await run(many)).toMatchObject({ references: [], dawVersion: "1.2", unread: expect.stringContaining("2000") });
    });

    it("follows links to folders, once", async () => {
        add("Packs", "a", "kick.wav");
        symlinkSync(join(root, "Packs"), join(folder, "Packs"));
        symlinkSync(folder, join(root, "Packs", "back"));
        expect((await run([])).files).toEqual([{ source: join(root, "Packs", "a", "kick.wav"), path: "Packs/a/kick.wav", outside: true }]);
    });

    it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("says which folder it can't open", async () => {
        add("Song", "Locked", "kick.wav");
        chmodSync(join(folder, "Locked"), 0);
        const collected = await run([]);
        chmodSync(join(folder, "Locked"), 0o700);
        expect(collected.unsaved).toEqual([{ name: "Locked", reason: "unreadable" }]);
    });

    it("stops when cancelled", async () => {
        const request = { projectFile: join(folder, "Song.daw"), projectCopy: join(folder, "Song.daw"), daw: daw([]), documents: root + "/Documents" };
        await expect(collect({ ...request, signal: AbortSignal.abort() })).rejects.toThrow("aborted");
    });

    it("only takes the samples used when the folder has too many files, or says so", async () => {
        const [used] = Array.from({ length: 1000 }, (_, index) => add("Song", `${index}.wav`));
        expect(paths(await run([sample("s0", used!)]))).toEqual(["0.wav"]);
        await expect(run(null)).rejects.toMatchObject({ kind: "too_many_files" });
        rmSync(used!);
        expect((await run(null)).files).toHaveLength(999);
    });

    it("saves a project it can't read, and says why", async () => {
        add("Song", "kick.wav");
        const collected = await run(new ProjectReadError("Too recent."));
        expect(collected).toMatchObject({ dawVersion: null, unread: "Too recent.", references: [] });
        expect(paths(collected)).toEqual(["kick.wav"]);
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(await run(new TypeError("a bug"))).toMatchObject({ unread: expect.stringContaining("couldn't read"), files: [{ path: "kick.wav" }] });
        expect(logged).toHaveBeenCalledOnce();
        logged.mockRestore();
    });

    it("never gives a sample the project file's place", async () => {
        const projectFile = add("Song", "Mix.wav.daw");
        const other = add("Packs", "Mix.wav.daw");
        const collected = await run([sample("s0", other)], projectFile);
        expect([collected.mainPath, ...paths(collected)]).toEqual(["Mix.wav.daw", "Samples/Collected/Mix.wav.daw"]);
    });
});
