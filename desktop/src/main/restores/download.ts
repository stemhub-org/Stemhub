// Brings one file into a folder being restored, and checks it is the one saved.
import { createHash } from "node:crypto";
import { constants, createWriteStream } from "node:fs";
import { chmod, copyFile, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import type { ApiClient } from "../api/client";
import { ApiError, networkError } from "../api/errors";
import { flush, isNotTheFile, sha256OfFile } from "../files/disk";
import { RestoreError } from "./errors";

export interface Wanted {
    sha256: string;
    size: number;
    /** Where to write it: nothing is there yet. */
    file: string;
}

export interface DownloadOptions {
    api: Pick<ApiClient, "downloadFile">;
    projectId: string;
    signal: AbortSignal;
    /** How long to wait before each new try, in milliseconds. */
    retryDelays: readonly number[];
}

/** Downloads a file, trying again when the network is cut: a large version shouldn't have to start over. */
export async function download(wanted: Wanted, options: DownloadOptions): Promise<void> {
    for (const delay of options.retryDelays) {
        try {
            return await downloadOnce(wanted, options);
        } catch (error) {
            if (!(error instanceof ApiError) || !error.retryable) throw error;
            await sleep(delay, undefined, { signal: options.signal });
        }
    }
    return downloadOnce(wanted, options);
}

async function downloadOnce({ sha256, size, file }: Wanted, { api, projectId, signal }: DownloadOptions): Promise<void> {
    const hash = createHash("sha256");
    let received = 0;
    const content = await api.downloadFile(projectId, sha256, signal);
    await pipeline(
        async function* () {
            for await (const chunk of content) {
                received += chunk.length;
                // Never fill the disk with something else.
                if (received > size) throw damaged();
                hash.update(chunk);
                yield chunk;
            }
        },
        createWriteStream(file, { flush: true }),
        { signal },
    );
    if (hash.digest("hex") === sha256) return;
    throw received < size ? networkError(new Error("The download stopped early.")) : damaged();
}

const damaged = () => new RestoreError("damaged_file", "A file of this version is not the one that was saved, so the version was not restored.");

/** Copies a file that should be the same. false: it isn't, or can't be read, and nothing is left of it. */
export async function copyIfSame(source: string, { sha256, file }: Wanted): Promise<boolean> {
    try {
        // Takes no space where the disk can share the bytes of two files (APFS).
        await copyFile(source, file, constants.COPYFILE_FICLONE);
        // The original may be read-only.
        await chmod(file, 0o644);
        // The copy is what counts: the original may be changing.
        if ((await sha256OfFile(file)) === sha256) {
            await flush(file);
            return true;
        }
    } catch (error) {
        if (isNotTheFile(error)) throw error;
    }
    await rm(file, { force: true });
    return false;
}
