import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveQueue, SaveStore, type QueueOptions } from ".";
import { ApiError, networkError, signedOutError } from "../api/errors";
import type { Branch, NewVersion, Version } from "../api/schemas";
import { projectWith } from "../daws/flStudio/testProject";
import { WorkingCopies } from "../workingCopies";

const ME = randomUUID();
const PROJECT = randomUUID();
const MAIN = randomUUID();

/** A server with the backend's rules on history. */
function fakeServer() {
    const files = new Set<string>();
    const branches = new Map<string, { name: string; start: string | null; by?: string }>([[MAIN, { name: "main", start: null }]]);
    const versions = new Map<string, NewVersion & { branch: string }>();
    const headOf = (branch: string) => [...versions.values()].findLast((version) => version.branch === branch)?.version_id ?? branches.get(branch)?.start ?? null;
    const toBranch = (id: string) => ({ id, name: branches.get(id)!.name, start_version_id: branches.get(id)!.start, created_by: branches.get(id)!.by ?? null }) as Branch;
    return {
        files,
        branches,
        versions,
        headOf,
        messagesOf: (branch: string) => [...versions.values()].filter((version) => version.branch === branch).map(({ message }) => message),
        /** Someone else saves on a branch. */
        push(branch: string): string {
            const version_id = randomUUID();
            versions.set(version_id, { version_id, branch, message: "theirs" } as NewVersion & { branch: string });
            return version_id;
        },
        checkMissing: vi.fn(async (_project: string, sha256s: readonly string[]) => sha256s.filter((sha256) => !files.has(sha256))),
        uploadFile: vi.fn(async (_project: string, sha256: string, path: string, _signal?: AbortSignal) => {
            readFileSync(path);
            files.add(sha256);
        }),
        createVersion: vi.fn(async (branch: string, version: NewVersion) => {
            if (!branches.has(branch)) throw new ApiError("refused", "Branch not found", { status: 404 });
            if (!versions.has(version.version_id)) {
                const parent = version.parent_version_id;
                if (parent !== null && !versions.has(parent)) throw new ApiError("refused", "no such parent", { status: 400 });
                if (headOf(branch) !== version.expected_head_version_id) throw new ApiError("outdated_save", "Someone saved", { status: 409 });
                versions.set(version.version_id, { ...version, branch });
            }
            return { id: version.version_id, branch_id: branch } as Version;
        }),
        listBranches: vi.fn(async () => [...branches.keys()].map(toBranch)),
        createBranch: vi.fn(async (_project: string, name: string, start: string | null) => {
            if (start !== null && !versions.has(start)) throw new ApiError("refused", "no such start", { status: 400 });
            const id = randomUUID();
            branches.set(id, { name, start, by: ME });
            return toBranch(id);
        }),
    };
}

let root: string;
let server: ReturnType<typeof fakeServer>;
let copies: WorkingCopies;
let queue: SaveQueue;
let account: () => Promise<string>;
let knownAccount: string | null;
const onSent = vi.fn();
const add = (path: string, content: string | Uint8Array) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
};
const open = async (more: Partial<QueueOptions> = {}) => {
    copies = await WorkingCopies.open(join(root, "working-copies.json"));
    queue = await SaveQueue.open({
        store: new SaveStore(join(root, "saves")),
        workingCopies: copies,
        signedIn: async () => ({ account: await account(), api: server }),
        knownAccount: () => knownAccount,
        documents: join(root, "Documents"),
        retryDelays: [1],
        onSent,
        ...more,
    });
};
/** Another run of the app, after a crash or not. */
const reopen = async (more: Partial<QueueOptions> = {}) => {
    await queue.close();
    await open(more);
};

let file: string;
/** Changes the project, as the DAW does, and saves a version of it. */
const save = async (message: string, content: string | Uint8Array = `project ${message}`) => {
    writeFileSync(file, content);
    return (await queue.save({ projectFile: file, message })).save.version.version_id;
};
const states = () => queue.list().map(({ save: { version }, state }) => [version.message, state]);
const allSent = () => vi.waitFor(() => expect(queue.list()).toEqual([]));
const offline = () => server.checkMissing.mockRejectedValue(networkError("offline"));
const online = () => {
    server.checkMissing.mockImplementation(async (_project, sha256s) => sha256s.filter((sha256) => !server.files.has(sha256)));
    queue.wake();
};

beforeEach(async () => {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-queue-")));
    server = fakeServer();
    account = async () => ME;
    knownAccount = ME;
    onSent.mockReset();
    file = add("Song/Song.flp", "new");
    await open();
    await copies.set({ file, account: ME, project_id: PROJECT, branch_id: MAIN, version_id: null, sha256: null, approved_outside: [] });
});
afterEach(async () => {
    await queue.close();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
});

describe("SaveQueue", () => {
    it("sends each save after the one it builds on, and tells", async () => {
        const first = await save("one");
        const second = await save("two");
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one", "two"]);
        expect(server.versions.get(second)).toMatchObject({ parent_version_id: first, expected_head_version_id: first });
        expect(copies.find(file)).toMatchObject({ version_id: second, branch_id: MAIN });
        expect(onSent.mock.calls.map(([{ save: sent }]) => sent.own_branch)).toEqual([null, null]);
        expect(readdirSync(join(root, "saves", "files"))).toEqual([]);
    });

    it("refuses a file it doesn't know, or one that didn't change", async () => {
        await expect(queue.save({ projectFile: add("Other/Other.flp", ""), message: null })).rejects.toMatchObject({ kind: "not_linked" });
        await save("one");
        await expect(queue.save({ projectFile: file, message: null })).rejects.toMatchObject({ kind: "unchanged" });
        rmSync(file);
        await expect(queue.save({ projectFile: file, message: null })).rejects.toMatchObject({ kind: "project_unreadable" });
        await save("two");
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one", "two"]);
    });

    it("keeps saving offline, through a restart, and sends in order once back", async () => {
        offline();
        await save("one");
        await save("two");
        await vi.waitFor(() => expect(queue.list()[0]?.problem).toMatch(/reach/));
        await reopen();
        await save("three");
        expect(states().map(([message]) => message)).toEqual(["one", "two", "three"]);
        expect(server.versions.size).toBe(0);
        online();
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one", "two", "three"]);
    });

    it("tries again by itself", async () => {
        server.uploadFile.mockRejectedValueOnce(networkError("cut"));
        server.createVersion.mockRejectedValueOnce(new ApiError("server", "down", { status: 500, retryable: true }));
        await save("one");
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one"]);
    });

    it("finds what the file holds after a crash between a save and its record", async () => {
        offline();
        const before = copies.find(file)!;
        const first = await save("one");
        await copies.set(before);
        await reopen();
        expect(copies.find(file)).toMatchObject({ version_id: first });
        online();
        await save("two");
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one", "two"]);
    });

    it("never sends a save with another user's sign-in", async () => {
        knownAccount = randomUUID();
        await expect(save("not mine")).rejects.toMatchObject({ kind: "other_account" });
        knownAccount = null;
        account = async () => randomUUID();
        await save("one");
        await vi.waitFor(() => expect(states()).toEqual([["one", "other_account"]]));
        expect(server.checkMissing).not.toHaveBeenCalled();
        account = async () => Promise.reject(signedOutError());
        queue.wake();
        await vi.waitFor(() => expect(queue.list()[0]).toMatchObject({ state: "waiting", problem: expect.stringMatching(/signed out/) }));
        account = async () => ME;
        queue.wake();
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one"]);
    });

    it("waits for the user to see the samples from outside the project's folder, once", async () => {
        const kick = add("Packs/kick.wav", "kick");
        const project = projectWith(kick);
        const first = await save("one", project);
        await save("two", projectWith(kick, kick));
        await reopen();
        expect(states()).toEqual([["one", "needs_approval"], ["two", "needs_approval"]]);
        expect(server.files.size).toBe(0);
        await queue.approve(first);
        await allSent();
        await save("three", project);
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one", "two", "three"]);
        await queue.approve(first);
    });

    it("keeps a refused save until the user decides, without making a branch", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        server.uploadFile.mockRejectedValueOnce(new ApiError("refused", "Wrong contents", { status: 400 }));
        const first = await save("one");
        await vi.waitFor(() => expect(states()).toEqual([["one", "failed"]]));
        expect(queue.list()[0]?.problem).toBe("Wrong contents");
        expect(server.branches.size).toBe(1);
        server.createVersion.mockRejectedValueOnce(new Error("bug"));
        await queue.retry(first);
        await vi.waitFor(() => expect(queue.list()[0]?.problem).toMatch(/went wrong/));
        expect(logged).toHaveBeenCalledOnce();
        await queue.retry(first);
        await allSent();
    });

    it("forgets a save, even while sending it: the next one builds on the version before", async () => {
        const first = await save("one");
        await allSent();
        server.uploadFile.mockImplementationOnce((_project, _sha256, _path, signal) => new Promise((_, reject) => signal!.addEventListener("abort", () => reject(signal!.reason))));
        const second = await save("two");
        const third = await save("three");
        await vi.waitFor(() => expect(server.uploadFile).toHaveBeenCalledTimes(2));
        await queue.discard(second);
        await allSent();
        expect(server.versions.get(third)).toMatchObject({ parent_version_id: first, message: "three" });
        await queue.discard(third);
        expect(server.messagesOf(MAIN)).toEqual(["one", "three"]);
    });

    it("never sends a save being forgotten, even waiting for its turn", async () => {
        offline();
        const first = await save("one");
        await vi.waitFor(() => expect(queue.list()[0]?.problem).toMatch(/reach/));
        writeFileSync(file, "two");
        const saving = queue.save({ projectFile: file, message: "two" });
        const forgetting = queue.discard(first);
        online();
        await Promise.all([saving, forgetting]);
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["two"]);
        expect(server.versions.has(first)).toBe(false);
    });

    it("goes on sending a save it couldn't forget", async () => {
        offline();
        const first = await save("one");
        const failing = vi.spyOn(SaveStore.prototype, "remove").mockRejectedValueOnce(new Error("disk"));
        await expect(queue.discard(first)).rejects.toThrow("disk");
        failing.mockRestore();
        online();
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one"]);
    });

    it("lets the last save forgotten be made again", async () => {
        const first = await save("one");
        await allSent();
        offline();
        const second = await save("two");
        await queue.discard(second);
        expect(copies.find(file)).toMatchObject({ version_id: first, sha256: null });
        await save("again", "project two");
        online();
        await allSent();
        expect(server.messagesOf(MAIN)).toEqual(["one", "again"]);
    });
});

describe("a save on an outdated version", () => {
    const NAME = /^main \d{4}-\d\d-\d\d \d\d\.\d\d$/;
    const ownBranch = () => [...server.branches.entries()].find(([id]) => id !== MAIN)!;

    it("goes on a new branch, with those that follow", async () => {
        const first = await save("one");
        await allSent();
        offline();
        await save("two");
        await save("three");
        server.push(MAIN);
        online();
        await allSent();
        const [id, { name, start }] = ownBranch();
        expect(name).toMatch(NAME);
        expect(start).toBe(first);
        expect(server.messagesOf(id)).toEqual(["two", "three"]);
        expect(server.messagesOf(MAIN)).toEqual(["one", "theirs"]);
        expect(copies.find(file)).toMatchObject({ branch_id: id, version_id: server.headOf(id) });
        expect(onSent.mock.calls[1]![0].save.own_branch).toEqual({ name, id });
        await save("four");
        await allSent();
        expect(server.messagesOf(id)).toEqual(["two", "three", "four"]);
        expect(server.branches.size).toBe(2);
    });

    it("makes one branch only, whenever the network or the app is cut", async () => {
        await save("one");
        await allSent();
        server.push(MAIN);
        const create = server.createBranch.getMockImplementation()!;
        server.createBranch.mockImplementationOnce(async (...args) => {
            await create(...args);
            throw networkError("cut after it was made");
        });
        // No second try before the restart.
        await reopen({ retryDelays: [60_000] });
        await save("two");
        await vi.waitFor(() => expect(queue.list()[0]?.problem).toMatch(/reach/));
        await reopen();
        await allSent();
        expect(server.branches.size).toBe(2);
        expect(server.messagesOf(ownBranch()[0])).toEqual(["two"]);
    });

    it("goes on a new one too when its branch or its version is gone", async () => {
        const first = await save("one");
        await allSent();
        server.versions.delete(first);
        server.branches.delete(MAIN);
        await save("two");
        await allSent();
        const [id, { name, start }] = ownBranch();
        expect(name).toMatch(/^Save /);
        expect(start).toBeNull();
        expect(server.messagesOf(id)).toEqual(["two"]);
    });

    it("never goes on someone else's branch of the same name", async () => {
        const first = await save("one");
        await allSent();
        const theirs = server.push(MAIN);
        const other = randomUUID();
        server.createBranch.mockImplementationOnce(async (_project, name) => {
            server.branches.set(other, { name, start: theirs, by: randomUUID() });
            throw networkError("cut");
        });
        await save("two");
        await allSent();
        expect(server.messagesOf(other)).toEqual([]);
        const own = [...server.branches].find(([id]) => id !== MAIN && id !== other)!;
        expect(own[1]).toMatchObject({ start: first, name: expect.stringMatching(/\(\d\)$/) });
        expect(server.messagesOf(own[0])).toEqual(["two"]);
    });

    it("goes on another new branch when the user tries again, if the first was taken too", async () => {
        await save("one");
        await allSent();
        server.push(MAIN);
        const create = server.createBranch.getMockImplementation()!;
        server.createBranch.mockImplementationOnce(async (...args) => {
            const branch = await create(...args);
            server.push(branch.id);
            return branch;
        });
        const second = await save("two");
        await vi.waitFor(() => expect(states()).toEqual([["two", "failed"]]));
        await queue.retry(second);
        await allSent();
        const [, , last] = [...server.branches.entries()];
        expect(server.messagesOf(last![0])).toEqual(["two"]);
        expect(onSent.mock.calls[1]![0].save.own_branch.id).toBe(last![0]);
    });

    it("isn't moved twice by itself", async () => {
        server.push(MAIN);
        server.createVersion.mockImplementation(async () => Promise.reject(new ApiError("outdated_save", "Someone saved", { status: 409 })));
        await save("one");
        await vi.waitFor(() => expect(states()).toEqual([["one", "failed"]]));
        expect(server.branches.size).toBe(2);
    });
});
