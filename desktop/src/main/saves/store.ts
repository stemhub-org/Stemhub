// The saves made and not yet on the server, with their own copy of every file:
// what is uploaded is what was saved, whatever happens to the project since.
//
//   <folder>/<version id>.json   a save, written once all its files are copied
//   <folder>/files/<sha256>      the copies, one for all the saves that need it
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { chmod, copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { codeOf, flush, isDiskFull, isInUse, isNotTheFile, sha256OfFile } from "../files/disk";
import { manifestPathSchema, manifestSchema } from "../files/manifest";
import { FileUnreadable, SaveError } from "./errors";

const saveSchema = z.object({
    format: z.literal(1),
    /** The user who made it: never sent with another's sign-in. */
    account: z.guid(),
    project_id: z.guid(),
    branch_id: z.guid(),
    /** The file saved, on this computer. */
    project_file: z.string(),
    created_at: z.iso.datetime(),
    /** What the server is asked to create. */
    version: z.object({
        version_id: z.guid(),
        expected_head_version_id: z.guid().nullable(),
        parent_version_id: z.guid().nullable(),
        message: z.string().nullable(),
        manifest: manifestSchema,
    }),
    /** The version's files that come from outside the project's folder, and where from. */
    outside: z.array(z.object({ path: manifestPathSchema, source: z.string() })),
    /** Whether the user agreed to upload those. */
    approved: z.boolean(),
    /** The branch made for this save, when it couldn't go on the one it was meant for. Named first,
     * then created (`id`): a crash in between doesn't make two. */
    own_branch: z.object({ name: z.string(), id: z.guid().nullable() }).nullable(),
    /** What the project uses that isn't in the version. */
    unsaved: z.array(z.object({ name: z.string(), reason: z.enum(["missing", "network", "unreadable"]) })),
});

export type Save = z.infer<typeof saveSchema>;

export interface Copy {
    sha256: string;
    size: number;
}

/** Copies a file into the store. Fails with FileUnreadable if the file is the problem. */
export type AddFile = (source: string) => Promise<Copy>;

export interface StoredSaves {
    /** Oldest first. */
    saves: readonly Save[];
    /** The records this app can't read, such as those of a newer one: kept, with their copies. */
    unreadable: readonly string[];
}

const RECORD = ".json";
const PARTIAL = ".part";

const diskFullOr = (error: unknown): unknown =>
    isDiskFull(error)
        ? new SaveError("disk_full", "This computer's disk is full. Free some space to save.", { cause: error })
        : error;

export class SaveStore {
    private readonly files: string;
    /** The copies of the saves being made, which no record names yet. */
    private readonly inUse = new Set<Set<string>>();
    private lastTurn: Promise<unknown> = Promise.resolve();

    constructor(private readonly folder: string) {
        this.files = join(folder, "files");
    }

    /** The store's copy of a file. */
    fileOf(sha256: string): string {
        return join(this.files, sha256);
    }

    /** Runs `make`, which adds the files of a save, and keeps the save it gives. If it fails, nothing is kept. */
    async collect<T>(make: (add: AddFile) => Promise<T>, saveOf: (made: T) => Save): Promise<T> {
        const names = new Set<string>();
        this.inUse.add(names);
        try {
            await mkdir(this.files, { recursive: true, mode: 0o700 });
            const made = await make((source) => this.copyIn(source, names));
            // Together: in between, nothing would say that the copies are needed.
            await this.inTurn(async () => {
                await this.write(saveOf(made));
                this.inUse.delete(names);
            });
            return made;
        } catch (error) {
            throw diskFullOr(error);
        } finally {
            this.inUse.delete(names);
            await this.tidy();
        }
    }

    /** The saves still to send. */
    async list(): Promise<StoredSaves> {
        const saves: Save[] = [];
        const unreadable: string[] = [];
        for (const { name, text } of await this.records()) {
            try {
                saves.push(saveSchema.parse(JSON.parse(text)));
            } catch (error) {
                console.error(`Couldn't read the save ${name}:`, error);
                unreadable.push(name);
            }
        }
        return { saves: saves.toSorted((a, b) => (a.created_at < b.created_at ? -1 : 1)), unreadable };
    }

    /** Writes what changed in a save still to send. */
    update(save: Save): Promise<void> {
        return this.inTurn(() => this.write(save));
    }

    /** Forgets a save, once it is on the server or no longer wanted. */
    async remove(versionId: string): Promise<void> {
        await rm(this.recordOf(versionId), { force: true });
        await this.tidy();
    }

    private recordOf(versionId: string): string {
        return join(this.folder, `${versionId}${RECORD}`);
    }

    private async copyIn(source: string, names: Set<string>): Promise<Copy> {
        const partial = `${randomUUID()}${PARTIAL}`;
        names.add(partial);
        const file = this.fileOf(partial);
        try {
            // Takes no space where the disk can share the bytes of two files (APFS).
            await copyFile(source, file, constants.COPYFILE_FICLONE);
        } catch (cause) {
            throw isNotTheFile(cause) ? diskFullOr(cause) : new FileUnreadable(source, { cause });
        }
        // The original may be read-only.
        await chmod(file, 0o600);
        // A record must never outlive its copies.
        await flush(file);
        const [sha256, { size }] = await Promise.all([sha256OfFile(file), stat(file)]);
        await this.inTurn(async () => {
            names.add(sha256);
            await replace(file, this.fileOf(sha256), size);
        });
        return { sha256, size };
    }

    private async write(save: Save): Promise<void> {
        const record = this.recordOf(save.version.version_id);
        // Whole or not there at all, even if the computer stops.
        await writeFile(record + PARTIAL, JSON.stringify(saveSchema.parse(save)), { mode: 0o600, flush: true });
        await rename(record + PARTIAL, record);
    }

    private async records(): Promise<{ name: string; text: string }[]> {
        const records: { name: string; text: string }[] = [];
        for (const name of await namesIn(this.folder)) {
            if (!name.endsWith(RECORD)) continue;
            // null: removed since the folder was read.
            const text = await readFile(join(this.folder, name), "utf8").catch(nullIfGone);
            if (text !== null) records.push({ name, text });
        }
        return records;
    }

    /** Deletes what no save needs. Failing to is no failure of the save: the next one tries again. */
    private async tidy(): Promise<void> {
        try {
            await this.inTurn(async () => {
                // Any hash in a record counts, so the copies of a save this app can't read are kept too.
                const needed = new Set((await this.records()).flatMap(({ text }) => text.match(/[0-9a-f]{64}/g) ?? []));
                const isUsed = (name: string) => needed.has(name) || [...this.inUse].some((names) => names.has(name));
                for (const name of await namesIn(this.files)) if (!isUsed(name)) await rm(this.fileOf(name), { force: true });
                // Records are written in turn: one still partial was cut by a crash.
                for (const name of await namesIn(this.folder)) if (name.endsWith(PARTIAL)) await rm(join(this.folder, name), { force: true });
            });
        } catch (error) {
            console.error("Couldn't delete the copies of finished saves:", error);
        }
    }

    /** One at a time: a copy is never deleted while a save starts to need it. */
    private inTurn<T>(task: () => Promise<T>): Promise<T> {
        const turn = this.lastTurn.then(task);
        this.lastTurn = turn.catch(() => undefined);
        return turn;
    }
}

const nullIfGone = (error: unknown): null => {
    if (codeOf(error) === "ENOENT") return null;
    throw error;
};

const namesIn = async (folder: string): Promise<string[]> => (await readdir(folder).catch(nullIfGone)) ?? [];

/** Puts a copy in its place. The same one may be there already, and being uploaded. */
async function replace(file: string, place: string, size: number): Promise<void> {
    try {
        await rename(file, place);
    } catch (error) {
        const present = await stat(place).catch(() => null);
        if (!isInUse(error) || present?.size !== size) throw error;
        await rm(file, { force: true });
    }
}
