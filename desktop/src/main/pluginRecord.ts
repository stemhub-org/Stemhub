// The StemHub plugin's own record of which version each project file holds, so
// that the app knows the projects of someone coming from the plugin. Only read:
// the plugin may still be in use.
import { readFile, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { z } from "zod";
import type { ApiClient } from "./api/client";
import { codeOf, sha256OfFile } from "./files/disk";
import type { WorkingCopies } from "./workingCopies";

const entrySchema = z.object({
    file: z.string().refine((file) => isAbsolute(file)),
    project_id: z.guid(),
    branch_id: z.guid(),
    version_id: z.guid(),
    /** The file's size and date when it held this version. */
    size_bytes: z.int(),
    modified_ms: z.int(),
});

type Entry = z.infer<typeof entrySchema>;

/** Where the plugin writes it (plugin/.../AppFolders.cpp). `appData` is the system's folder for apps' data. */
export function pluginRecordFile(platform: NodeJS.Platform, appData: string, env: NodeJS.ProcessEnv): string {
    // On Windows, not the folder that follows the user from one computer to another.
    const folder = platform === "win32" ? (env.LOCALAPPDATA ?? join(appData, "..", "Local")) : appData;
    return join(folder, "Stemhub", "working-copies.json");
}

export interface ImportOptions {
    record: string;
    workingCopies: WorkingCopies;
    signedIn: () => Promise<{ account: string; api: Pick<ApiClient, "listProjects"> }>;
}

/** Adds the files the app doesn't know yet, from the projects of the user signed in. */
export async function importPluginRecord({ record, workingCopies, signedIn }: ImportOptions): Promise<void> {
    const unknown = (await readEntries(record)).filter(({ file }) => workingCopies.find(file) === null);
    if (unknown.length === 0) return;
    const { account, api } = await signedIn();
    // The plugin doesn't say who saved: another user's files wait for their sign-in.
    const projects = new Set((await api.listProjects()).map(({ id }) => id));
    for (const entry of unknown.filter(({ project_id }) => projects.has(project_id))) {
        const { file, project_id, branch_id, version_id } = entry;
        await workingCopies.add({ file, account, project_id, branch_id, version_id, sha256: await contentsThen(entry), approved_outside: [] });
    }
}

async function readEntries(record: string): Promise<readonly Entry[]> {
    const text = await readFile(record, "utf8").catch((error: unknown) => {
        if (codeOf(error) === "ENOENT") return null;
        throw error;
    });
    if (text === null) return [];
    const { files } = z.object({ files: z.array(z.unknown()) }).parse(JSON.parse(text));
    const entries = files.flatMap((file) => entrySchema.safeParse(file).data ?? []);
    if (entries.length < files.length) console.error(`${files.length - entries.length} of the plugin's working copies can't be read.`);
    return entries;
}

/** The hash of the file if it still is as the plugin left it, else null: it counts as changed. */
async function contentsThen(entry: Entry): Promise<string | null> {
    try {
        if (!(await isUntouched(entry))) return null;
        const sha256 = await sha256OfFile(entry.file);
        // The DAW may have saved it meanwhile.
        return (await isUntouched(entry)) ? sha256 : null;
    } catch {
        // Gone, or on a drive that isn't plugged in.
        return null;
    }
}

async function isUntouched({ file, size_bytes, modified_ms }: Entry): Promise<boolean> {
    // In whole numbers: as a decimal one, the date can be rounded up to the next millisecond.
    const { size, mtimeNs } = await stat(file, { bigint: true });
    return size === BigInt(size_bytes) && mtimeNs / 1_000_000n === BigInt(modified_ms);
}
