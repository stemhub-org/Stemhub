// A save, second half: from this computer to the server. Doing it again after
// a failure only sends what is still missing, and never makes a second version.
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import type { Version } from "../api/schemas";
import { filesOf } from "../files/manifest";
import { BranchRefused } from "./errors";
import type { Save, SaveStore } from "./store";

export interface SendOptions {
    api: Pick<ApiClient, "checkMissing" | "uploadFile" | "createVersion">;
    store: SaveStore;
    signal?: AbortSignal;
    /** How many of the files the server didn't have are uploaded. */
    onProgress?: (done: number, total: number) => void;
}

/** Creates the version, then forgets the local copy. If it fails, the save stays in the store.
 * Fails with `BranchRefused` when it could go on another branch. */
export async function sendSave(save: Save, options: SendOptions): Promise<Version> {
    const { api, store, signal } = options;
    const files = [...new Set(filesOf(save.version.manifest).map(({ sha256 }) => sha256))];
    await upload(await api.checkMissing(save.project_id, files, signal), save, options);
    signal?.throwIfAborted();
    const version = await createVersion(save, options);
    // The version exists: a leftover record is only sent again, to no effect.
    await store.remove(save.version.version_id).catch((error: unknown) => console.error("Couldn't forget a finished save:", error));
    return version;
}

async function createVersion(save: Save, options: SendOptions): Promise<Version> {
    const create = () =>
        options.api.createVersion(save.branch_id, save.version).catch((error: unknown) => {
            throw isAboutBranch(error) ? new BranchRefused(error) : error;
        });
    try {
        return await create();
    } catch (error) {
        // The server dropped files nothing used yet, between the check and now.
        if (!(error instanceof ApiError) || error.kind !== "missing_files") throw error;
        await upload(error.missing, save, options);
        return create();
    }
}

const isAboutBranch = (error: unknown): error is ApiError =>
    error instanceof ApiError && (error.kind === "outdated_save" || (error.kind === "refused" && [400, 404].includes(error.status)));

async function upload(missing: readonly string[], save: Save, { api, store, signal, onProgress }: SendOptions): Promise<void> {
    const own = new Set(filesOf(save.version.manifest).map(({ sha256 }) => sha256));
    const files = missing.filter((sha256) => own.has(sha256));
    for (const [index, sha256] of files.entries()) {
        signal?.throwIfAborted();
        onProgress?.(index, files.length);
        await api.uploadFile(save.project_id, sha256, store.fileOf(sha256), signal);
    }
    onProgress?.(files.length, files.length);
}
