// @vitest-environment node
import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openCore, type Core } from "./core";
import { Session } from "./session";
import { WorkingCopies } from "./workingCopies";

const ids = { user: randomUUID(), project: randomUUID(), branch: randomUUID(), version: randomUUID() };
const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const manifest = {
    manifest_version: 3,
    daw: { name: "Some DAW", version: null },
    main_path: "Song.daw",
    project_files: [{ path: "Song.daw", sha256: EMPTY_SHA256, size_bytes: 0 }],
    assets: [],
    references: [],
};
const version = {
    id: ids.version,
    branch_id: ids.branch,
    created_by: null,
    message: null,
    parent_version_id: null,
    merged_version_id: null,
    source_daw: null,
    source_project_filename: null,
    manifest_json: manifest,
    created_at: "2026-12-22T10:00:00Z",
};

const OTHER = randomUUID();
let root: string;
let session: Session;
let core: Core;
const requests = vi.fn();
const checks = vi.fn();
const onMe = vi.fn();
const onProjects = vi.fn();
const open = () =>
    openCore({ session, apiUrl: "http://stemhub.test", appVersion: "1.0.0", appData: join(root, "app"), documents: join(root, "Documents"), pluginRecord: join(root, "plugin.json"), importRetryMs: 5, sharedFolders: [join(root, "Desktop")] });

beforeEach(async () => {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-core-")));
    session = new Session({ file: join(root, "session"), cipher: { isAvailable: () => false, encrypt: () => Buffer.from(""), decrypt: () => "" } });
    vi.stubGlobal("fetch", async (url: string, { headers }: { headers: Headers }) => {
        const path = new URL(url).pathname;
        requests(path);
        const token = headers.get("Authorization");
        if (path === "/auth/me") await onMe();
        if (token === "Bearer other" && path === "/auth/me") return Response.json({ id: OTHER, username: "other", email: "other@example.com" });
        if (path.endsWith("/check-missing")) checks(token);
        if (token !== "Bearer good") return Response.json({ detail: "no" }, { status: 401 });
        if (path === "/auth/me") return Response.json({ id: ids.user, username: "me", email: "me@example.com" });
        if (path === "/projects/") return onProjects();
        if (path === `/versions/${ids.version}`) return Response.json(version);
        if (path.endsWith(`/blobs/${EMPTY_SHA256}`)) return new Response("");
        return Response.json({ detail: "Not found" }, { status: 404 });
    });
    core = await open();
});
afterEach(async () => {
    await core.close();
    vi.unstubAllGlobals();
    for (const mock of [requests, checks, onMe, onProjects]) mock.mockReset();
    rmSync(root, { recursive: true, force: true });
});

describe("the app core", () => {
    it("records what a restored project holds, for the saves that follow", async () => {
        session.save("good", { remember: false });
        const request = { projectId: ids.project, versionId: ids.version, parentFolder: join(root, "Restored") };
        const { projectFile } = await core.restore(request);
        await core.restore(request);
        expect(requests.mock.calls.filter(([path]) => path === "/auth/me")).toHaveLength(1);
        const reopened = await WorkingCopies.open(join(root, "app", "working-copies.json"));
        expect(reopened.find(projectFile)).toEqual({
            file: projectFile,
            account: ids.user,
            project_id: ids.project,
            branch_id: ids.branch,
            version_id: ids.version,
            sha256: EMPTY_SHA256,
            approved_outside: [],
        });
        await expect(core.queue.save({ projectFile, message: null })).rejects.toMatchObject({ kind: "unchanged" });
    });

    it("sends what waits as soon as the user signs in, and forgets a refused session", async () => {
        mkdirSync(join(root, "Song"));
        const file = join(root, "Song", "Song.flp");
        writeFileSync(file, "project");
        await core.workingCopies.set({ file, account: ids.user, project_id: ids.project, branch_id: ids.branch, version_id: null, sha256: null, approved_outside: [] });
        await core.queue.save({ projectFile: file, message: null });
        await vi.waitFor(() => expect(core.queue.list()[0]?.problem).toMatch(/signed out/));
        expect(requests).not.toHaveBeenCalled();
        session.save("old", { remember: false });
        await vi.waitFor(() => expect(requests).toHaveBeenCalledOnce());
        await vi.waitFor(() => expect(session.token).toBeNull());
        session.save("good", { remember: false });
        await vi.waitFor(() => expect(core.queue.list()[0]?.problem).toBe("Not found"));
        expect(requests).toHaveBeenLastCalledWith(`/projects/${ids.project}/blobs/check-missing`);
    });

    it("never sends a save as the user who signs in meanwhile", async () => {
        const file = join(root, "Song.flp");
        writeFileSync(file, "project");
        await core.workingCopies.set({ file, account: ids.user, project_id: ids.project, branch_id: ids.branch, version_id: null, sha256: null, approved_outside: [] });
        // While the first user is being recognised.
        onMe.mockImplementationOnce(async () => session.save("other", { remember: false }));
        session.save("good", { remember: false });
        await core.queue.save({ projectFile: file, message: null });
        await vi.waitFor(() => expect(core.queue.list()[0]?.state).toBe("other_account"));
        expect(checks).not.toHaveBeenCalled();
        writeFileSync(file, "changed");
        await expect(core.queue.save({ projectFile: file, message: null })).rejects.toMatchObject({ kind: "other_account" });
        session.save("good", { remember: false });
        await vi.waitFor(() => expect(checks).toHaveBeenCalledExactlyOnceWith("Bearer good"));
    });

    it("knows the projects saved with the plugin once the user signs in, even if the server is away at first", async () => {
        const file = join(root, "Song.flp");
        writeFileSync(file, "saved with the plugin");
        const { size, mtimeMs } = statSync(file);
        const entry = { file, project_id: ids.project, branch_id: ids.branch, version_id: ids.version, size_bytes: size, modified_ms: Math.floor(mtimeMs) };
        writeFileSync(join(root, "plugin.json"), JSON.stringify({ files: [entry] }));
        onProjects.mockResolvedValueOnce(Response.json({ detail: "down" }, { status: 503 })).mockResolvedValue(Response.json([{ id: ids.project, name: "Song", owner_id: ids.user }]));
        session.save("good", { remember: false });
        await vi.waitFor(() => expect(core.workingCopies.find(file)).toMatchObject({ account: ids.user, version_id: ids.version }));
        expect(onProjects).toHaveBeenCalledTimes(2);
        await expect(core.queue.save({ projectFile: file, message: null })).rejects.toMatchObject({ kind: "unchanged" });
    });

    it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("reads the plugin's record a bit later when it is in use", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const record = join(root, "plugin.json");
        const file = join(root, "Song.flp");
        const entry = { file, project_id: ids.project, branch_id: ids.branch, version_id: ids.version, size_bytes: 1, modified_ms: 1 };
        writeFileSync(record, JSON.stringify({ files: [entry] }), { mode: 0o000 });
        onProjects.mockImplementation(() => Response.json([{ id: ids.project, name: "Song", owner_id: ids.user }]));
        session.save("good", { remember: false });
        await vi.waitFor(() => expect(logged).toHaveBeenCalled());
        chmodSync(record, 0o600);
        await vi.waitFor(() => expect(core.workingCopies.find(file)).toMatchObject({ version_id: ids.version, sha256: null }));
        logged.mockRestore();
    });
});
