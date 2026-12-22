// @vitest-environment node
// Save then restore on a real backend: skipped without STEMHUB_TEST_API_URL (see README.md).
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { restoreVersion } from ".";
import { createApiClient, type ApiClient } from "../api/client";
import { newAccount } from "../api/testAccount";
import { samplePathsIn } from "../daws/flStudio/samplePaths";
import { projectWith } from "../daws/flStudio/testProject";
import { prepareSave, SaveStore, sendSave, type SaveRequest } from "../saves";

const baseUrl = process.env.STEMHUB_TEST_API_URL ?? "";

describe.skipIf(!baseUrl)("a restore from the StemHub API", () => {
    let root: string;
    let documents: string;
    let api: ApiClient;
    let store: SaveStore;
    let ids: { projectId: string; branchId: string };
    const add = (path: string, content: string | Uint8Array) => {
        const file = join(root, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content);
        return file;
    };
    const save = async (projectFile: string, parent: string | null) => {
        const request: SaveRequest = { ...ids, account: (await api.me()).id, projectFile, headVersionId: parent, parentVersionId: parent, message: null };
        return (await prepareSave(request, { store, documents })).save;
    };

    beforeAll(async () => {
        root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-restore-backend-")));
        documents = join(root, "Documents");
        store = new SaveStore(join(root, "saves"));
        const { token } = await newAccount(baseUrl);
        api = createApiClient({ baseUrl, appVersion: "0.1.0", token: () => token, onSignedOut: () => undefined });
        const project = await api.createProject("Night Drive");
        const main = (await api.listBranches(project.id))[0] ?? (await api.createBranch(project.id, "main", null));
        ids = { projectId: project.id, branchId: main.id };
    });
    afterAll(() => rmSync(root, { recursive: true, force: true }));

    it("gives back what was saved, even cut on the way, and saves the same again", async () => {
        const kicks = [add("Packs/a/kick.wav", "kick a"), add("Packs/b/KICK.wav", "kick b")];
        const large = Buffer.alloc(3_000_000, "stems ");
        add("Song/Drums/caf\u0065\u0301.wav", large);
        add("Song/empty.wav", "");
        const project = projectWith(...kicks);
        const first = await sendSave(await save(add("Song/Night Drive.flp", project), null), { api, store });
        // Another computer: nothing of it is left here.
        rmSync(join(root, "Packs"), { recursive: true });
        rmSync(join(root, "Song"), { recursive: true });

        const parentFolder = join(documents, "StemHub", "Night Drive", "main");
        const request = { projectId: ids.projectId, versionId: first.id, parentFolder };
        const cut = new AbortController();
        await expect(restoreVersion(request, { api, documents, signal: cut.signal, onProgress: (done) => done === 2 && cut.abort() })).rejects.toThrow("aborted");
        expect(readdirSync(parentFolder)).toEqual([]);

        const { folder, projectFile, missing, uncorrected, unread } = await restoreVersion(request, { api, documents });
        expect({ missing, uncorrected, unread }).toEqual({ missing: [], uncorrected: [], unread: null });
        expect(readFileSync(join(folder, "Drums", "caf\u00e9.wav")).equals(large)).toBe(true);
        expect(readFileSync(join(folder, "empty.wav"))).toHaveLength(0);
        // "kick.wav" and "KICK 2.wav": the second can't be found by its name.
        const paths = samplePathsIn(readFileSync(projectFile)).map(({ path }) => path);
        expect(readFileSync(join(folder, "Samples", "Collected", "KICK 2.wav"), "utf8")).toBe("kick b");
        expect(paths).toEqual([kicks[0], join(folder, "Samples", "Collected", "KICK 2.wav")]);

        const again = await save(projectFile, first.id);
        const { assets, references } = first.manifest_json as { assets: { path: string }[]; references: { path: string }[] };
        const byPath = (files: readonly { path: string }[]) => files.toSorted((a, b) => (a.path < b.path ? -1 : 1));
        expect(byPath(again.version.manifest.assets)).toEqual(byPath(assets));
        expect(again.version.manifest.references.map(({ path }) => path)).toEqual(references.map(({ path }) => path));
        expect(again.outside).toEqual([]);
        await sendSave(again, { api, store });
    });

    it("restores a version saved by the plugin", async () => {
        const other = await api.createBranch(ids.projectId, "plugin", null);
        const content = { project: projectWith("/Users/me/Samples/hat.wav"), hat: "hat" };
        const files = { project: add("Old/Old Song.flp", content.project), hat: add("Old/Samples/hat.wav", content.hat) };
        const { sha256OfFile } = await import("../files/disk");
        const refs = { project: await sha256OfFile(files.project), hat: await sha256OfFile(files.hat) };
        await api.uploadFile(ids.projectId, refs.project, files.project);
        await api.uploadFile(ids.projectId, refs.hat, files.hat);
        const manifest = {
            manifest_version: 2,
            source_daw: "FL Studio",
            source_project_filename: "Old Song.flp",
            project_file: { sha256: refs.project, size_bytes: content.project.length, path: "Old Song.flp" },
            assets: [{ sha256: refs.hat, size_bytes: 3, path: "Samples/hat.wav" }],
        };
        const version = await api.createVersion(other.id, { version_id: randomUUID(), expected_head_version_id: null, parent_version_id: null, message: null, manifest });
        const restored = await restoreVersion({ projectId: ids.projectId, versionId: version.id, parentFolder: join(root, "restores") }, { api, documents });
        expect(restored).toMatchObject({ daw: { name: "FL Studio", version: null }, missing: [], uncorrected: [] });
        expect(readFileSync(restored.projectFile).equals(content.project)).toBe(true);
        expect(readFileSync(join(restored.folder, "Samples", "hat.wav"), "utf8")).toBe("hat");
    });
});
