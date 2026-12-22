// @vitest-environment node
// The client against a real backend: skipped without STEMHUB_TEST_API_URL (see README.md).
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApiClient, type ApiClient } from "./client";

const baseUrl = process.env.STEMHUB_TEST_API_URL ?? "";

describe.skipIf(!baseUrl)("the StemHub API", () => {
    const onSignedOut = vi.fn();
    const content = randomBytes(200_000);
    const sha256 = createHash("sha256").update(content).digest("hex");
    const manifest = {
        manifest_version: 3,
        daw: { name: "FL Studio", version: "24.1.1.4285" },
        main_path: "Night Drive.flp",
        project_files: [{ sha256, size_bytes: content.length, path: "Night Drive.flp" }],
        assets: [],
        references: [],
    };
    let folder: string;
    let token: string;
    let api: ApiClient;

    const post = (path: string, body: unknown) =>
        fetch(new URL(path, baseUrl), { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

    beforeAll(async () => {
        folder = await mkdtemp(join(tmpdir(), "stemhub-backend-"));
        const name = `desk${randomBytes(4).toString("hex")}`;
        const account = { email: `${name}@example.com`, password: randomBytes(18).toString("base64url") };
        const registered = await post("/auth/register", { ...account, username: name, accept_terms: true });
        expect(registered.status, await registered.text()).toBe(200);
        ({ access_token: token } = (await (await post("/auth/login", account)).json()) as { access_token: string });
        api = createApiClient({ baseUrl, appVersion: "0.1.0", token: () => token, onSignedOut });
    });
    afterAll(() => rm(folder, { recursive: true, force: true }));

    it("saves, lists, branches and gives the files back", async () => {
        const project = await api.createProject("Night Drive");
        expect((await api.listProjects()).map(({ id }) => id)).toEqual([project.id]);
        expect(project.owner_id).toBe((await api.me()).id);
        const main = (await api.listBranches(project.id))[0] ?? (await api.createBranch(project.id, "main", null));

        const save = { version_id: randomUUID(), expected_head_version_id: null, parent_version_id: null, message: "First", manifest };
        await expect(api.createVersion(main.id, save)).rejects.toMatchObject({ kind: "missing_files", missing: [sha256] });
        expect(await api.checkMissing(project.id, [sha256])).toEqual([sha256]);
        await writeFile(join(folder, "Night Drive.flp"), content);
        await api.uploadFile(project.id, sha256, join(folder, "Night Drive.flp"));
        expect(await api.checkMissing(project.id, [sha256])).toEqual([]);

        const version = await api.createVersion(main.id, save);
        expect(version).toMatchObject({ id: save.version_id, message: "First", source_daw: "FL Studio" });
        // The answer was lost and the save sent again: still one version.
        expect((await api.createVersion(main.id, save)).id).toBe(version.id);
        await expect(api.createVersion(main.id, { ...save, version_id: randomUUID() })).rejects.toMatchObject({
            kind: "outdated_save",
            headVersionId: version.id,
        });
        expect((await api.updateMessage(version.id, "Louder kick")).message).toBe("Louder kick");
        expect((await api.getVersion(version.id)).message).toBe("Louder kick");
        expect((await api.listVersions(main.id, { limit: 10 })).map(({ id }) => id)).toEqual([version.id]);
        expect(await api.listVersions(main.id, { limit: 10, before: version.id })).toEqual([]);
        expect((await api.createBranch(project.id, "remix", version.id)).start_version_id).toBe(version.id);

        const received: Uint8Array[] = [];
        for await (const chunk of await api.downloadFile(project.id, sha256)) received.push(chunk);
        expect(Buffer.concat(received).equals(content)).toBe(true);
    });

    it("notices a sign-out made elsewhere", async () => {
        expect((await post("/auth/logout", {})).status).toBe(200);
        await expect(api.me()).rejects.toMatchObject({ kind: "signed_out" });
        expect(onSignedOut).toHaveBeenCalledExactlyOnceWith(token);
    });
});
