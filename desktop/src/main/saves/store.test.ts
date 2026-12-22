import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveStore, type Save } from "./store";

const failCopy = vi.hoisted(() => ({ code: null as string | null }));
const pause = vi.hoisted(() => ({ listing: null as (() => Promise<void>) | null }));
vi.mock("node:fs/promises", async (original) => {
    const real = await original<typeof import("node:fs/promises")>();
    const copyFile: typeof real.copyFile = async (...args) => {
        if (failCopy.code) throw Object.assign(new Error(failCopy.code), { code: failCopy.code });
        return real.copyFile(...args);
    };
    const readdir = (async (folder: string) => {
        if (folder.endsWith("files")) await pause.listing?.();
        return real.readdir(folder);
    }) as typeof real.readdir;
    return { ...real, copyFile, readdir, default: { ...real, copyFile, readdir } };
});

let root: string;
let store: SaveStore;
const file = (name: string, content: string) => {
    writeFileSync(join(root, name), content);
    return join(root, name);
};
const copies = () => readdirSync(join(root, "saves", "files"));

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "stemhub-store-"));
    store = new SaveStore(join(root, "saves"));
});
afterEach(() => {
    failCopy.code = null;
    rmSync(root, { recursive: true, force: true });
});

const save = (number: number, files: readonly { sha256: string; size: number }[]): Save => ({
    format: 1,
    account: "aaaaaaaa-1111-4111-8111-111111111111",
    project_id: "11111111-1111-4111-8111-111111111111",
    branch_id: "22222222-2222-4222-8222-222222222222",
    project_file: "/me/Song.daw",
    created_at: `2026-12-22T10:00:0${number}.000Z`,
    version: {
        version_id: `33333333-3333-4333-8333-33333333333${number}`,
        expected_head_version_id: null,
        parent_version_id: null,
        message: null,
        manifest: {
            manifest_version: 3,
            daw: { name: "Some DAW", version: null },
            main_path: "0.daw",
            project_files: files.map(({ sha256, size }, index) => ({ sha256, size_bytes: size, path: `${index}.daw` })).slice(0, 1),
            assets: files.map(({ sha256, size }, index) => ({ sha256, size_bytes: size, path: `${index}.daw` })).slice(1),
            references: [],
        },
    },
    outside: [],
    approved: true,
    own_branch: null,
    unsaved: [],
});

describe("SaveStore", () => {
    it("keeps the bytes of the moment, once each", async () => {
        const source = file("a.wav", "one");
        const copy = await store.collect(async (add) => {
            const first = await add(source);
            const second = await add(file("b.wav", "one"));
            expect(second).toEqual(first);
            return [save(1, [first]), first] as const;
        }, ([made]) => made);
        writeFileSync(source, "two");
        expect(copies()).toEqual([copy[1].sha256]);
        expect(copy[1].size).toBe(3);
        expect(readFileSync(store.fileOf(copy[1].sha256), "utf8")).toBe("one");
        if (process.platform !== "win32") expect(statSync(join(root, "saves")).mode & 0o077).toBe(0);
    });

    it("lists the saves to send, oldest first, after a restart too", async () => {
        for (const number of [2, 1]) await store.collect(async (add) => save(number, [await add(file("a.daw", "a"))]), (made) => made);
        const reopened = new SaveStore(join(root, "saves"));
        expect((await reopened.list()).saves.map(({ created_at }) => created_at.at(-6))).toEqual(["1", "2"]);
        expect((await reopened.list()).saves[0]).toEqual(save(1, [{ sha256: copies()[0]!, size: 1 }]));
    });

    it("has nothing to list before the first save", async () => expect(await store.list()).toEqual({ saves: [], unreadable: [] }));

    it("deletes the copies no other save needs", async () => {
        const make = (number: number, ...contents: string[]) =>
            store.collect(async (add) => save(number, await Promise.all(contents.map((content) => add(file(`${content}.wav`, content))))), (made) => made);
        const first = await make(1, "shared", "mine");
        const second = await make(2, "shared", "other");
        await store.remove(first.version.version_id);
        expect(copies()).toHaveLength(2);
        expect((await store.list()).saves.map(({ version }) => version.version_id)).toEqual([second.version.version_id]);
        await store.remove(second.version.version_id);
        expect(copies()).toEqual([]);
    });

    it("never deletes the copies of a save being made", async () => {
        const first = await store.collect(async (add) => save(1, [await add(file("a.wav", "a"))]), (made) => made);
        await store.collect(async (add) => {
            const copy = await add(file("a.wav", "a"));
            await store.remove(first.version.version_id);
            return save(2, [copy]);
        }, (made) => made);
        expect(copies()).toHaveLength(1);
    });

    it("leaves nothing of a save that failed, nor of a crash", async () => {
        await expect(
            store.collect(async (add) => {
                await add(file("a.wav", "a"));
                writeFileSync(join(root, "saves", "files", "x.part"), "cut by a crash");
                writeFileSync(join(root, "saves", "x.json.part"), "{");
                throw new Error("no");
            }, (made: Save) => made),
        ).rejects.toThrow("no");
        expect(copies()).toEqual([]);
        expect(readdirSync(join(root, "saves"))).toEqual(["files"]);
        expect(await store.list()).toEqual({ saves: [], unreadable: [] });
    });

    it("says when the disk is full, and when a file can't be read", async () => {
        const add = (path: string) => store.collect(async (copy) => save(1, [await copy(path)]), (made) => made);
        await expect(add(join(root, "gone.wav"))).rejects.toMatchObject({ name: "FileUnreadable" });
        failCopy.code = "EMFILE";
        await expect(add(file("a.wav", "a"))).rejects.toMatchObject({ code: "EMFILE" });
        failCopy.code = "ENOSPC";
        await expect(add(file("a.wav", "a"))).rejects.toMatchObject({ name: "SaveError", kind: "disk_full" });
    });

    it("never deletes the copies of a save recorded during a cleanup", async () => {
        const source = file("a.wav", "a");
        const first = await store.collect(async (add) => save(1, [await add(file("b.wav", "b"))]), (made) => made);
        const second = store.collect(async (add) => {
            const copy = await add(source);
            // The cleanup has read the records, without this one's, and waits for it before it deletes.
            const cleaning = new Promise<void>((resolve) => {
                pause.listing = async () => {
                    pause.listing = null;
                    resolve();
                    await Promise.race([second, new Promise((done) => setTimeout(done, 100))]);
                };
            });
            void store.remove(first.version.version_id);
            await cleaning;
            return save(2, [copy]);
        }, (made) => made);
        const { sha256 } = (await second).version.manifest.project_files[0]!;
        await store.remove(first.version.version_id);
        expect(copies()).toEqual([sha256]);
    });

    it("keeps a record it can't read, with its copies, and says so", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const make = (number: number, content: string) => store.collect(async (add) => save(number, [await add(file("a.wav", content))]), (made) => made);
        const [theirs, mine] = [await make(1, "theirs"), await make(2, "mine")];
        const { sha256 } = theirs.version.manifest.project_files[0]!;
        const record = `${theirs.version.version_id}.json`;
        writeFileSync(join(root, "saves", record), JSON.stringify({ format: 2, copies: [sha256] }));
        expect(await store.list()).toEqual({ saves: [mine], unreadable: [record] });
        await store.remove(mine.version.version_id);
        expect(copies()).toEqual([sha256]);
        expect(logged).toHaveBeenCalled();
        logged.mockRestore();
    });
});
