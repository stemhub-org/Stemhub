import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { fileUnreadableError } from "./errors";

/**
 * A form with one file, read from the disk as it is sent, and without its name
 * on the user's computer. The file is hashed on the way: if it isn't `sha256`
 * any more, the form is left unfinished, so the server never stores it.
 */
export async function* fileForm(path: string, sha256: string, boundary: string): AsyncGenerator<Uint8Array> {
    const hash = createHash("sha256");
    yield Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${sha256}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    );
    try {
        for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
            hash.update(chunk);
            yield chunk;
        }
    } catch (cause) {
        throw fileUnreadableError(cause);
    }
    if (hash.digest("hex") !== sha256) throw fileUnreadableError(new Error("Not the file that was announced."));
    yield Buffer.from(`\r\n--${boundary}--\r\n`);
}
