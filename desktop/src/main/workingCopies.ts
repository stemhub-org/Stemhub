// Which version each project file of this computer holds: what a save of it
// builds on, whether it changed since, and where the save goes.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { codeOf } from "./files/disk";
import { pathKey } from "./files/manifest";

const workingCopySchema = z.object({
    /** The project file. It may be missing, on a drive that isn't plugged in. */
    file: z.string().min(1),
    /** The user who linked it. */
    account: z.guid(),
    project_id: z.guid(),
    branch_id: z.guid(),
    /** The version it was last saved to, or restored from. null: none yet. */
    version_id: z.guid().nullable(),
    /** The file's contents then. null: not known, so it counts as changed. */
    sha256: z.string().nullable(),
    /** The samples from outside its folder that the user agreed to upload. */
    approved_outside: z.array(z.string()),
});

const recordSchema = z.object({ format: z.literal(1), files: z.array(workingCopySchema) });

export type WorkingCopy = z.infer<typeof workingCopySchema>;

/** Enough for every project someone works on: those recorded first drop out. */
const MAX_COPIES = 1000;

const keyOf = (file: string) => pathKey(resolve(file));

export class WorkingCopies {
    private lastWrite: Promise<void> = Promise.resolve();
    private nextWrite: Promise<void> | null = null;

    private constructor(
        private readonly record: string,
        private copies: readonly WorkingCopy[],
    ) {}

    static async open(record: string): Promise<WorkingCopies> {
        return new WorkingCopies(record, await read(record));
    }

    find(file: string): WorkingCopy | null {
        return this.copies.find((copy) => keyOf(copy.file) === keyOf(file)) ?? null;
    }

    /** The last recorded first. */
    list(): readonly WorkingCopy[] {
        return this.copies;
    }

    /** Replaces what was known of this file. */
    set(copy: WorkingCopy): Promise<void> {
        const others = this.copies.filter(({ file }) => keyOf(file) !== keyOf(copy.file));
        return this.keep([copy, ...others].slice(0, MAX_COPIES));
    }

    /** Adds a file after the others, unless it is known already. */
    async add(copy: WorkingCopy): Promise<void> {
        if (this.find(copy.file) === null) await this.keep([...this.copies, copy].slice(0, MAX_COPIES));
    }

    update(change: (copy: WorkingCopy) => WorkingCopy): Promise<void> {
        return this.keep(this.copies.map(change));
    }

    /** True at once for the app; on the disk when it ends. */
    private keep(copies: readonly WorkingCopy[]): Promise<void> {
        this.copies = copies;
        // Changes made while a write waits its turn go with it.
        this.nextWrite ??= this.lastWrite.then(() => {
            this.nextWrite = null;
            return this.write(this.copies);
        }).catch((error: unknown) => {
            // The app goes on: at the next start, the queue finds again what the saves waiting tell.
            console.error("Couldn't record the working copies:", error);
        });
        this.lastWrite = this.nextWrite;
        return this.nextWrite;
    }

    private async write(files: readonly WorkingCopy[]): Promise<void> {
        await mkdir(dirname(this.record), { recursive: true });
        await writeFile(`${this.record}.part`, JSON.stringify({ format: 1, files }), { mode: 0o600, flush: true });
        await rename(`${this.record}.part`, this.record);
    }
}

async function read(record: string): Promise<readonly WorkingCopy[]> {
    const text = await readFile(record, "utf8").catch((error: unknown) => {
        if (codeOf(error) === "ENOENT") return null;
        // It may be fine: never replaced by an empty one.
        throw error;
    });
    if (text === null) return [];
    try {
        return recordSchema.parse(JSON.parse(text)).files;
    } catch (error) {
        console.error("Couldn't read the working copies:", error);
        // Kept aside rather than overwritten.
        await rename(record, `${record}.unreadable`);
        return [];
    }
}
