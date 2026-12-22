// What saves and restores need from the disk.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

/** The SHA-256 of a file's contents, in lowercase hexadecimal. */
export async function sha256OfFile(file: string): Promise<string> {
    const hash = createHash("sha256");
    await pipeline(createReadStream(file), hash);
    return hash.digest("hex");
}

/** The system's code for a failed file operation, such as "ENOENT". */
export const codeOf = (error: unknown): string | null =>
    error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : null;

export const isDiskFull = (error: unknown): boolean => ["ENOSPC", "EDQUOT"].includes(codeOf(error) ?? "");

/** Failures to copy that aren't the file's: nothing else would be copied either. */
export const isNotTheFile = (error: unknown): boolean =>
    isDiskFull(error) || ["EMFILE", "ENFILE", "ENOMEM", "EROFS"].includes(codeOf(error) ?? "");

/** What Windows answers about a file or folder that a program has open. */
export const isInUse = (error: unknown): boolean => ["EPERM", "EACCES", "EBUSY"].includes(codeOf(error) ?? "");

/** Waits until a file's bytes are on the disk: they survive the computer stopping. */
export async function flush(file: string): Promise<void> {
    const handle = await open(file, "r+");
    try {
        await handle.sync();
    } finally {
        await handle.close();
    }
}
