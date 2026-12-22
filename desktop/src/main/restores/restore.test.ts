import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restoreVersion, type RestoreOptions } from ".";
import { ApiError, networkError } from "../api/errors";
import type { Version } from "../api/schemas";
import { samplePathsIn } from "../daws/flStudio/samplePaths";
import { flp, pluginEvent, projectWith, versionEvent } from "../daws/flStudio/testProject";

const disk = vi.hoisted(() => ({ free: Infinity, renameFailures: 0 }));
vi.mock("node:fs/promises", async (original) => {
    const real = await original<typeof import("node:fs/promises")>();
    const statfs = async () => ({ bavail: disk.free, bsize: 1 });
    const rename: typeof real.rename = async (...args) => {
        if (disk.renameFailures-- > 0) throw Object.assign(new Error("in use"), { code: "EPERM" });
        return real.rename(...args);
    };
    return { ...real, statfs, rename, default: { ...real, statfs, rename } };
});

const VERSION_ID = "1a2b3c4d-1111-4111-8111-111111111111";
const FOLDER = "Song-1a2b3c4d";
const sha = (content: string | Uint8Array) => createHash("sha256").update(content).digest("hex");

let root: string;
let parent: string;
const add = (path: string, content: string | Uint8Array) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
};
const entries = () => (existsSync(parent) ? readdirSync(parent) : []);
const text = (...path: string[]) => readFileSync(join(parent, FOLDER, ...path), "utf8");

type Content = string | Uint8Array;
interface Reference {
    id: string;
    name: string;
    path: string | null;
}

/** A server with one version, saved by the app, or by the plugin if it has no references. */
function serverWith(project: Content, assets: Record<string, Content>, references?: Reference[]) {
    const files = new Map([project, ...Object.values(assets)].map((content) => [sha(content), Buffer.from(content)]));
    const ref = (path: string, content: Content) => ({ sha256: sha(content), size_bytes: Buffer.from(content).length, path });
    const listed = Object.entries(assets).map(([path, content]) => ref(path, content));
    const manifest = references
        ? { manifest_version: 3, daw: { name: "FL Studio", version: "24.1" }, main_path: "Song.flp", project_files: [ref("Song.flp", project)], assets: listed, references }
        : { manifest_version: 2, source_daw: "FL Studio", project_file: ref("Song.flp", project), assets: listed };
    return {
        files,
        getVersion: vi.fn(async () => ({ id: VERSION_ID, manifest_json: manifest as unknown }) as Version),
        downloadFile: vi.fn(async (_project: string, sha256: string, _signal?: AbortSignal): Promise<AsyncIterable<Uint8Array>> => {
            const content = files.get(sha256)!;
            return (async function* () {
                yield content.subarray(0, 2);
                yield content.subarray(2);
            })();
        }),
    };
}
type Server = ReturnType<typeof serverWith>;
const restore = (api: Server, more: Partial<RestoreOptions> & { reuseFrom?: string[] } = {}) => {
    const { reuseFrom, ...options } = more;
    return restoreVersion({ projectId: "p", versionId: VERSION_ID, parentFolder: parent, reuseFrom }, { api, documents: join(root, "Documents"), retryDelays: [0, 0], ...options });
};
const sampleIn = (file: string) => samplePathsIn(readFileSync(file)).map(({ path }) => path);

beforeEach(() => {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-restore-")));
    parent = join(root, "StemHub", "Night", "main");
});
afterEach(() => {
    disk.free = Infinity;
    disk.renameFailures = 0;
    rmSync(root, { recursive: true, force: true });
});

describe("restoreVersion", () => {
    it("brings every file back in a new folder, each content downloaded once", async () => {
        const api = serverWith("flp", { "Drums/kick.wav": "kick", "kick.wav": "another kick", "copy.wav": "kick", "empty.wav": "" }, []);
        const onProgress = vi.fn();
        const restored = await restore(api, { onProgress });
        expect(restored).toMatchObject({ folder: join(parent, FOLDER), projectFile: join(parent, FOLDER, "Song.flp"), projectSha256: sha("flp"), daw: { version: "24.1" } });
        expect([text("Song.flp"), text("Drums", "kick.wav"), text("kick.wav"), text("copy.wav"), text("empty.wav")]).toEqual(["flp", "kick", "another kick", "kick", ""]);
        expect(readdirSync(join(parent, FOLDER)).toSorted()).toEqual([".stemhub-restored", "Drums", "Song.flp", "copy.wav", "empty.wav", "kick.wav"].toSorted());
        expect(text(".stemhub-restored")).toBe(VERSION_ID);
        expect(api.downloadFile).toHaveBeenCalledTimes(4);
        expect(onProgress.mock.calls).toEqual([0, 1, 2, 3, 4, 5].map((done) => [done, 5]));
    });

    it("never touches an earlier restore", async () => {
        const api = serverWith("flp", {}, []);
        await restore(api);
        writeFileSync(join(parent, FOLDER, "Song.flp"), "my changes");
        expect((await restore(api)).folder).toBe(join(parent, `${FOLDER} (2)`));
        expect((await restore(api)).folder).toBe(join(parent, `${FOLDER} (3)`));
        expect(text("Song.flp")).toBe("my changes");
    });

    it("shows nothing until everything is there", async () => {
        const api = serverWith("flp", { "kick.wav": "kick" }, []);
        const seen: string[][] = [];
        const send = api.downloadFile.getMockImplementation()!;
        api.downloadFile.mockImplementation((...args) => {
            seen.push(entries().filter((name) => !name.startsWith(".")));
            return send(...args);
        });
        await restore(api);
        expect(seen).toEqual([[], []]);
        expect(entries()).toEqual([FOLDER]);
    });

    it("goes on after a network cut, and gives up in the end", async () => {
        const api = serverWith("flp", { "kick.wav": "kick" }, []);
        const cut = async () =>
            (async function* () {
                yield Buffer.from("ki");
                throw networkError(null);
            })();
        const short = async () => (async function* () { yield Buffer.from("k"); })();
        api.downloadFile.mockImplementationOnce(short).mockImplementationOnce(cut);
        await restore(api);
        expect(text("Song.flp")).toBe("flp");

        rmSync(parent, { recursive: true });
        api.downloadFile.mockImplementation(cut);
        await expect(restore(api)).rejects.toMatchObject({ kind: "network", retryable: true });
        expect(entries()).toEqual([]);
        const calls = api.downloadFile.mock.calls.length;
        api.downloadFile.mockRejectedValueOnce(new ApiError("signed_out", ""));
        await expect(restore(api)).rejects.toMatchObject({ kind: "signed_out" });
        expect(api.downloadFile).toHaveBeenCalledTimes(calls + 1);
    });

    it("leaves nothing of a version with a damaged file", async () => {
        for (const content of ["kicx", "longer than announced"]) {
            const api = serverWith("flp", { "kick.wav": "kick" }, []);
            api.files.set(sha("kick"), Buffer.from(content));
            await expect(restore(api)).rejects.toMatchObject({ name: "RestoreError", kind: "damaged_file" });
            expect(entries()).toEqual([]);
        }
    });

    it("leaves nothing when cancelled", async () => {
        const cancel = new AbortController();
        const api = serverWith("flp", { "kick.wav": "kick" }, []);
        await expect(restore(api, { signal: cancel.signal, onProgress: (done) => done === 1 && cancel.abort() })).rejects.toThrow("aborted");
        expect(entries()).toEqual([]);
        await expect(restore(api, { signal: AbortSignal.abort() })).rejects.toThrow("aborted");
    });

    it("says when there isn't enough space, before downloading the samples", async () => {
        disk.free = 5;

        const api = serverWith("flp", { "a.wav": "kick", "b.wav": "snare" }, []);
        await expect(restore(api)).rejects.toMatchObject({ kind: "disk_full" });
        expect(api.downloadFile).toHaveBeenCalledTimes(1);
        expect(entries()).toEqual([]);
    });

    it("says when it can't write there", async () => {
        parent = join(add("a file", ""), "main");
        await expect(restore(serverWith("flp", {}, []))).rejects.toMatchObject({ kind: "folder_unwritable" });
    });

    it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("says so too for a folder it can't look into", async () => {
        mkdirSync(parent, { recursive: true });
        chmodSync(parent, 0o600);
        await expect(restore(serverWith("flp", {}, []))).rejects.toMatchObject({ kind: "folder_unwritable" });
        chmodSync(parent, 0o700);
    });

    it("gives each of two restores at once a folder of its own", async () => {
        const api = serverWith("flp", { "kick.wav": "kick" }, []);
        const restored = await Promise.all([restore(api), restore(api)]);
        expect(restored.map(({ folder }) => basename(folder)).toSorted()).toEqual([FOLDER, `${FOLDER} (2)`]);
        expect(entries().toSorted()).toEqual([FOLDER, `${FOLDER} (2)`]);
    });

    it("waits for an antivirus to be done with the new files", async () => {
        disk.renameFailures = 2;
        await restore(serverWith("flp", {}, []));
        expect(entries()).toEqual([FOLDER]);
    });

    it("never replaces a folder that appeared meanwhile", async () => {
        const api = serverWith("flp", {}, []);
        await expect(restore(api, { onProgress: (done) => done === 1 && mkdirSync(join(parent, FOLDER)) })).rejects.toMatchObject({ kind: "folder_taken" });
        expect(entries()).toEqual([FOLDER]);
    });

    it("frees the space of a restore cut by a crash, and nothing else", async () => {
        const old = new Date(Date.now() - 48 * 60 * 60 * 1000);
        const left = (name: string, marked: boolean, time: Date) => {
            const file = add(join("StemHub/Night/main", name, marked ? ".stemhub-partial" : "kick.wav"), "");
            utimesSync(file, time, time);
        };
        left(".Song-1.partial-00000001", true, old);
        left(".Song-1.partial-00000002", true, new Date());
        left(".Song-1.partial-00000003", false, old);
        left("Mine", true, old);
        await restore(serverWith("flp", {}, []));
        expect(entries().toSorted()).toEqual([".Song-1.partial-00000002", ".Song-1.partial-00000003", "Mine", FOLDER]);
    });
});

describe("the samples already on this computer", () => {
    it("aren't downloaded, and are copied rather than linked", async () => {
        const mine = add("Song/Samples/renamed.wav", "kick");
        add("Song/changed.wav", "SNARE");
        const api = serverWith("flp", { "kick.wav": "kick", "snare.wav": "snare" }, []);
        await restore(api, { reuseFrom: [join(root, "Song")] });
        expect(api.downloadFile.mock.calls.map(([, sha256]) => sha256)).toEqual([sha("flp"), sha("snare")]);
        writeFileSync(mine, "changed since");
        expect([text("kick.wav"), text("snare.wav")]).toEqual(["kick", "snare"]);
        if (process.platform !== "win32") expect(statSync(join(parent, FOLDER, "kick.wav")).mode & 0o200).toBe(0o200);
    });

    it("are found where the project used them", async () => {
        const kick = add("Packs/kick.wav", "kick");
        const api = serverWith(projectWith(kick), { "Samples/Collected/kick.wav": "kick" }, [{ id: "s0", name: "kick.wav", path: "Samples/Collected/kick.wav" }]);
        const { missing, uncorrected, projectFile } = await restore(api);
        expect(api.downloadFile).toHaveBeenCalledTimes(1);
        expect({ missing, uncorrected }).toEqual({ missing: [], uncorrected: [] });
        // The original is the same: nothing to correct.
        expect(sampleIn(projectFile)).toEqual([kick]);
    });
});

describe("the project's sample paths", () => {
    const references = (...paths: (string | null)[]) => paths.map((path, index) => ({ id: `s${index}`, name: "kick.wav", path }));

    it("are corrected when the DAW would open another file", async () => {
        const changed = add("Packs/kick.wav", "changed since");
        const project = projectWith(changed, "D:\\b\\kick.wav");
        const api = serverWith(project, { "Samples/kick.wav": "kick", "Samples/kick 2.wav": "other" }, references("Samples/kick.wav", "Samples/kick 2.wav"));
        const { projectFile, projectSha256, folder } = await restore(api);
        // Where the files are now, not where they were downloaded.
        expect(sampleIn(projectFile)).toEqual([join(folder, "Samples", "kick.wav"), join(folder, "Samples", "kick 2.wav")]);
        expect(projectSha256).toBe(sha(readFileSync(projectFile)));
        expect(projectSha256).not.toBe(sha(project));
        expect(readFileSync(changed, "utf8")).toBe("changed since");
    });

    it("tell what is missing, here", async () => {
        const mine = add("Packs/snare.wav", "snare");
        const project = projectWith(join(root, "gone/kick.wav"), mine);
        const { missing } = await restore(serverWith(project, {}, references(null, null)));
        // The second one was missing when saved, but not on this computer.
        expect(missing).toEqual(["kick.wav"]);
    });

    it("are left alone in a project the app can't read, which is restored all the same", async () => {
        const api = serverWith("from the future", { "kick.wav": "kick" }, references("kick.wav", null));
        const restored = await restore(api);
        expect(restored).toMatchObject({ missing: ["kick.wav"], uncorrected: [], unread: expect.any(String) });
        expect(text("Song.flp")).toBe("from the future");
    });

    it("name the samples the app can't correct, as those of the DAW's plugins", async () => {
        const project = flp([versionEvent(), pluginEvent("/Users/me/Kits/snare.wav")]);
        const api = serverWith(project, { "Samples/Collected/snare.wav": "snare" }, [{ id: "p0", name: "snare.wav", path: "Samples/Collected/snare.wav" }]);
        expect(await restore(api)).toMatchObject({ missing: [], uncorrected: ["snare.wav"], unread: null });
    });

    it("are still corrected for the others when one isn't recognised", async () => {
        const project = projectWith("D:\\a\\kick.wav", "D:\\b\\kick.wav");
        const odd = [{ id: "s9", name: "odd.wav", path: "odd.wav" }, { id: "s1", name: "moved.wav", path: "odd.wav" }];
        const api = serverWith(project, { "Samples/kick.wav": "kick", "Samples/kick 2.wav": "other", "odd.wav": "odd" }, [references("Samples/kick.wav")[0]!, ...odd]);
        const { projectFile, folder, uncorrected, unread } = await restore(api);
        expect({ uncorrected, unread }).toEqual({ uncorrected: ["odd.wav", "moved.wav"], unread: null });
        expect(sampleIn(projectFile)[1]).toBe("D:\\b\\kick.wav");
        expect(readdirSync(folder)).toContain("odd.wav");
    });

    it("are never led to another file of the same name in the plugin's versions", async () => {
        const outside = add("Packs/kick.wav", "another kick");
        const same = add("Mine/hat.wav", "hat");
        const project = projectWith("D:\\song\\Samples\\kick.wav", outside, same);
        const { projectFile, missing, uncorrected } = await restore(serverWith(project, { "Samples/kick.wav": "kick", "hat.wav": "hat" }));
        expect(sampleIn(projectFile)).toEqual(["D:\\song\\Samples\\kick.wav", outside, same]);
        expect({ missing, uncorrected }).toEqual({ missing: [], uncorrected: ["kick.wav"] });
    });

    it("are found by name in the plugin's versions", async () => {
        const project = projectWith("/Users/me/what?.wav", "/Users/me/a/kick.wav", "/Users/me/hat.wav", "/Users/me/gone.wav");
        const api = serverWith(project, { "what?.wav": "what", "a/kick.wav": "a", "b/kick.wav": "b", "hat.wav": "hat" });
        const { projectFile, folder, missing, uncorrected } = await restore(api);
        expect(basename(projectFile)).toBe("Song.flp");
        // Renamed to work on Windows too, so its path is corrected.
        expect(sampleIn(projectFile)).toEqual([join(folder, "what_.wav"), "/Users/me/a/kick.wav", "/Users/me/hat.wav", "/Users/me/gone.wav"]);
        expect({ missing, uncorrected }).toEqual({ missing: ["gone.wav"], uncorrected: ["kick.wav"] });
    });

    it("don't matter for a DAW whose projects aren't read", async () => {
        const api = serverWith("als", { "kick.wav": "kick" }, []);
        const { manifest_json } = await api.getVersion();
        const manifest = JSON.parse(JSON.stringify(manifest_json).replaceAll("Song.flp", "Set/Song.als"));
        api.getVersion.mockResolvedValue({ id: VERSION_ID, manifest_json: manifest } as Version);
        const restored = await restore(api);
        expect(restored).toMatchObject({ projectFile: join(parent, FOLDER, "Set", "Song.als"), unread: null, missing: [] });
    });

    it("don't matter for a project that is a folder", async () => {
        const api = serverWith("flp", {}, []);
        const file = { sha256: sha("flp"), size_bytes: 3, path: "Song.logicx/ProjectData" };
        const manifest_json = { manifest_version: 3, daw: { name: "Logic Pro" }, main_path: "Song.logicx", project_files: [file], assets: [], references: [] };
        api.getVersion.mockResolvedValue({ id: VERSION_ID, manifest_json } as unknown as Version);
        expect(await restore(api)).toMatchObject({ projectFile: join(parent, FOLDER, "Song.logicx"), projectSha256: null });
    });
});
