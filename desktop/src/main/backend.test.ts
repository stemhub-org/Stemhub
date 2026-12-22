// @vitest-environment node
// From the plugin to the app, on a real backend: skipped without STEMHUB_TEST_API_URL (see README.md).
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApiClient } from "./api/client";
import { newAccount } from "./api/testAccount";
import { openCore, type Core } from "./core";
import { sha256OfFile } from "./files/disk";
import { Session } from "./session";

const baseUrl = process.env.STEMHUB_TEST_API_URL ?? "";

describe.skipIf(!baseUrl)("someone coming from the plugin", () => {
    let root: string;
    let core: Core | undefined;
    let token: string;
    beforeAll(async () => {
        root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-core-backend-")));
        ({ token } = await newAccount(baseUrl));
    });
    afterAll(async () => {
        await core?.close();
        rmSync(root, { recursive: true, force: true });
    });

    it("goes on in the app from the version their project holds", async () => {
        const plugin = createApiClient({ baseUrl, appVersion: "0.1.0", token: () => token, onSignedOut: () => undefined });
        const project = await plugin.createProject("Old Song");
        const main = (await plugin.listBranches(project.id))[0] ?? (await plugin.createBranch(project.id, "main", null));
        mkdirSync(join(root, "Old Song"));
        const file = join(root, "Old Song", "Old Song.flp");
        writeFileSync(file, "made with the plugin");
        const { size, mtimeMs } = statSync(file);
        const sha256 = await sha256OfFile(file);
        await plugin.uploadFile(project.id, sha256, file);
        const manifest = { manifest_version: 2, source_daw: "FL Studio", source_project_filename: "Old Song.flp", project_file: { sha256, size_bytes: size, path: "Old Song.flp" }, assets: [] };
        const old = await plugin.createVersion(main.id, { version_id: randomUUID(), expected_head_version_id: null, parent_version_id: null, message: "plugin", manifest });
        const entry = { file, project_id: project.id, branch_id: main.id, version_id: old.id, size_bytes: size, modified_ms: Math.floor(mtimeMs) };
        writeFileSync(join(root, "plugin.json"), JSON.stringify({ files: [entry, { ...entry, file: join(root, "theirs.flp"), project_id: randomUUID() }] }));

        const session = new Session({ file: join(root, "session"), cipher: { isAvailable: () => false, encrypt: () => Buffer.from(""), decrypt: () => "" } });
        const opened = await openCore({ session, apiUrl: baseUrl, appVersion: "0.1.0", appData: join(root, "app"), documents: join(root, "Documents"), pluginRecord: join(root, "plugin.json"), sharedFolders: [] });
        core = opened;
        session.save(token, { remember: false });
        await vi.waitFor(() => expect(opened.workingCopies.list().map((copy) => copy.file)).toEqual([file]), 5000);
        await expect(opened.queue.save({ projectFile: file, message: null })).rejects.toMatchObject({ kind: "unchanged" });

        writeFileSync(file, "changed in the app");
        await opened.queue.save({ projectFile: file, message: "app" });
        await vi.waitFor(() => expect(opened.queue.list()).toEqual([]), 5000);
        expect(await plugin.listBranches(project.id)).toHaveLength(1);
        const versions = await plugin.listVersions(main.id, { limit: 5 });
        expect(versions.map(({ message, parent_version_id }) => [message, parent_version_id])).toEqual([["app", old.id], ["plugin", null]]);
    });
});
