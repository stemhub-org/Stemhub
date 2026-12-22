// @vitest-environment node
// Saves on a real backend: skipped without STEMHUB_TEST_API_URL (see README.md).
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prepareSave, SaveQueue, SaveStore, sendSave, type SaveRequest } from ".";
import { createApiClient, type ApiClient } from "../api/client";
import { networkError } from "../api/errors";
import { newAccount } from "../api/testAccount";
import { projectWith } from "../daws/flStudio/testProject";
import { filesOf, manifestSchema } from "../files/manifest";
import { WorkingCopies } from "../workingCopies";

const baseUrl = process.env.STEMHUB_TEST_API_URL ?? "";

describe.skipIf(!baseUrl)("a save on the StemHub API", () => {
    let root: string;
    let api: ApiClient;
    let store: SaveStore;
    let request: SaveRequest;
    const add = (path: string, content: string | Uint8Array) => {
        const file = join(root, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content);
        return file;
    };

    beforeAll(async () => {
        root = realpathSync.native(mkdtempSync(join(tmpdir(), "stemhub-save-backend-")));
        store = new SaveStore(join(root, "saves"));
        const { token } = await newAccount(baseUrl);
        api = createApiClient({ baseUrl, appVersion: "0.1.0", token: () => token, onSignedOut: () => undefined });
        const project = await api.createProject("Night Drive");
        const main = (await api.listBranches(project.id))[0] ?? (await api.createBranch(project.id, "main", null));
        const outside = [add("Packs/a/kick.wav", "kick a"), add("Packs/b/KICK.wav", "kick b")];
        add("Song/Drums/caf\u0065\u0301.wav", "accents");
        add("Song/empty.wav", "");
        add("Song/copy.wav", "kick a");
        add("Song/con.mid", "reserved by Windows");
        if (process.platform !== "win32") add('Song/what? "yes".wav', "refused by Windows");
        const projectFile = add("Song/Night Drive.flp", projectWith(...outside, join(root, "gone.wav")));
        request = { projectFile, account: (await api.me()).id, projectId: project.id, branchId: main.id, headVersionId: null, parentVersionId: null, message: "First" };
    });
    afterAll(() => rmSync(root, { recursive: true, force: true }));

    it("gives back the same bytes, even cut on the way", async () => {
        const { save } = await prepareSave(request, { store, documents: join(root, "Documents") });
        const cut = new AbortController();
        const onProgress = (done: number) => (done === 2 ? cut.abort() : undefined);
        await expect(sendSave(save, { api, store, signal: cut.signal, onProgress })).rejects.toThrow("aborted");
        expect(await api.listVersions(request.branchId, { limit: 5 })).toEqual([]);

        const reopened = new SaveStore(join(root, "saves"));
        const [kept] = (await reopened.list()).saves;
        const contents = new Map<string, Buffer>();
        const uploads = vi.fn();
        const version = await sendSave(kept!, { api, store: reopened, onProgress: uploads });
        const manifest = manifestSchema.parse(version.manifest_json);
        expect(manifest).toEqual(save.version.manifest);
        expect(uploads.mock.calls[0]).toEqual([0, new Set(filesOf(manifest).map(({ sha256 }) => sha256)).size - 2]);

        for (const { path, sha256 } of filesOf(manifest)) {
            const chunks: Uint8Array[] = [];
            for await (const chunk of await api.downloadFile(request.projectId, sha256)) chunks.push(chunk);
            contents.set(path, Buffer.concat(chunks));
        }
        const text = (path: string) => contents.get(path)?.toString();
        expect(text("Samples/Collected/kick.wav")).toBe("kick a");
        expect(text("Samples/Collected/KICK 2.wav")).toBe("kick b");
        expect(text("Drums/caf\u00e9.wav")).toBe("accents");
        expect(text("empty.wav")).toBe("");
        expect(text("_con.mid")).toBe("reserved by Windows");
        if (process.platform !== "win32") expect(text("what_ _yes_.wav")).toBe("refused by Windows");
        expect(contents.get("Night Drive.flp")?.equals(projectWith(join(root, "Packs/a/kick.wav"), join(root, "Packs/b/KICK.wav"), join(root, "gone.wav")))).toBe(true);
        expect((await reopened.list()).saves).toEqual([]);
    });

    it("refuses a save on an outdated version, and keeps it", async () => {
        const { save } = await prepareSave(request, { store, documents: join(root, "Documents") });
        await expect(sendSave(save, { api, store })).rejects.toMatchObject({ name: "BranchRefused", cause: { kind: "outdated_save" } });
        expect((await store.list()).saves.map(({ version }) => version.version_id)).toEqual([save.version.version_id]);
    });

    it("puts a save on a new branch when someone saved meanwhile, through a restart", async () => {
        const projectFile = add("Late/Late.flp", "mine 1");
        const project = await api.createProject("Late");
        const main = (await api.listBranches(project.id))[0] ?? (await api.createBranch(project.id, "main", null));
        const signedIn = async () => ({ account: request.account, api });
        const workingCopies = await WorkingCopies.open(join(root, "working-copies.json"));
        const options = { store: new SaveStore(join(root, "queue")), workingCopies, api, signedIn, knownAccount: () => request.account, documents: join(root, "Documents") };
        await workingCopies.set({ file: projectFile, account: request.account, project_id: project.id, branch_id: main.id, version_id: null, sha256: null, approved_outside: [] });
        const queue = await SaveQueue.open(options);
        await queue.save({ projectFile, message: "mine 1" });
        const sent = () => vi.waitFor(() => expect(queue.list()).toEqual([]), 5000);
        await sent();
        await queue.close();
        const first = workingCopies.find(projectFile)!.version_id!;

        // Two saves offline, while someone else saves.
        const cut = await SaveQueue.open({ ...options, signedIn: () => Promise.reject(networkError("offline")) });
        for (const message of ["mine 2", "mine 3"]) {
            writeFileSync(projectFile, message);
            await cut.save({ projectFile, message });
        }
        await cut.close();
        const theirs = await prepareSave({ ...request, projectFile: add("Theirs/Late.flp", "theirs"), projectId: project.id, branchId: main.id, headVersionId: first, parentVersionId: first, message: "theirs" }, options);
        await sendSave(theirs.save, options);

        const back = await SaveQueue.open(options);
        await vi.waitFor(() => expect(back.list()).toEqual([]), 5000);
        await back.close();
        const branches = await api.listBranches(project.id);
        const own = branches.find(({ id }) => id !== main.id)!;
        const messages = async (branch: string) => (await api.listVersions(branch, { limit: 10 })).map(({ message }) => message);
        expect(branches).toHaveLength(2);
        expect(own).toMatchObject({ start_version_id: first, name: expect.stringMatching(/^main \d{4}-/) });
        expect(await messages(own.id)).toEqual(["mine 3", "mine 2"]);
        expect(await messages(main.id)).toEqual(["theirs", "mine 1"]);
        expect(workingCopies.find(projectFile)?.branch_id).toBe(own.id);
    });
});
