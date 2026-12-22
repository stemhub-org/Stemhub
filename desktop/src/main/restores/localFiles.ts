// The version's files that this computer already has.
import { stat } from "node:fs/promises";
import { sha256OfFile } from "../files/disk";
import type { ManifestFile } from "../files/manifest";

const sizeOf = (file: string) => stat(file).then((stats) => (stats.isFile() ? stats.size : null), () => null);
const hashOf = (file: string) => sha256OfFile(file).catch(() => null);

/** Whether a file of this computer has the contents of one of the version's. */
export async function isOneOf(file: string, wanted: readonly ManifestFile[]): Promise<boolean> {
    const size = await sizeOf(file);
    if (!wanted.some(({ size_bytes }) => size_bytes === size)) return false;
    const hash = await hashOf(file);
    return wanted.some(({ sha256 }) => sha256 === hash);
}

/**
 * Where to copy the wanted files from, by SHA-256. Of the `candidates`, only
 * those of a wanted size are read: a whole folder isn't hashed for one sample.
 */
export async function findLocally(candidates: Iterable<string>, wanted: readonly ManifestFile[], signal?: AbortSignal): Promise<Map<string, string>> {
    const missing = new Map(wanted.map(({ sha256, size_bytes }) => [sha256, size_bytes]));
    const found = new Map<string, string>();
    for (const file of new Set(candidates)) {
        signal?.throwIfAborted();
        if (missing.size === 0) break;
        const size = await sizeOf(file);
        if (size === null || ![...missing.values()].includes(size)) continue;
        const sha256 = await hashOf(file);
        if (sha256 !== null && missing.delete(sha256)) found.set(sha256, file);
    }
    return found;
}
