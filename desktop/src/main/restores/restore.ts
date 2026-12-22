// Brings a version back, in a new folder that only appears once it is complete.
import { mkdir, readFile, statfs, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import type { ApiClient } from "../api/client";
import { dawFor, type DawModule } from "../daws";
import { isDiskFull, sha256OfFile } from "../files/disk";
import { filesAround, isInside } from "../files/folderFiles";
import { MAX_FILES, type ManifestFile } from "../files/manifest";
import { copyIfSame, download, type Wanted } from "./download";
import { RestoreError } from "./errors";
import { findLocally } from "./localFiles";
import { NewFolder } from "./newFolder";
import { correctProject, keptSamples, missingSamples, projectFolder, readProject } from "./samples";
import { readVersionFiles, type VersionFiles } from "./versionFiles";

const DOWNLOADS_AT_ONCE = 4;
const RETRY_DELAYS_MS = [1000, 4000];

export interface RestoreRequest {
    projectId: string;
    versionId: string;
    /** Where the new folder goes. Created if needed. */
    parentFolder: string;
    /** Folders that may hold the same samples, such as the project's current one: those aren't downloaded. */
    reuseFrom?: readonly string[];
}

export interface RestoreOptions {
    api: Pick<ApiClient, "getVersion" | "downloadFile">;
    /** The user's documents folder. */
    documents: string;
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
    retryDelays?: readonly number[];
}

export interface Restored {
    folder: string;
    /** What the DAW opens. */
    projectFile: string;
    /** Of the project file as restored: it differs from the version's when its sample paths were corrected.
     * null when the project is a folder. */
    projectSha256: string | null;
    /** What saved the version. */
    daw: VersionFiles["daw"];
    /** The samples neither restored nor on this computer: to say before the project is opened,
     * since saving it without them can lose their paths. */
    missing: readonly string[];
    /** The samples the DAW may not open, or may take for others. */
    uncorrected: readonly string[];
    /** Why the project's samples couldn't be checked, or null. */
    unread: string | null;
}

export async function restoreVersion(request: RestoreRequest, options: RestoreOptions): Promise<Restored> {
    const version = await options.api.getVersion(request.versionId);
    options.signal?.throwIfAborted();
    const files = readVersionFiles(version.manifest_json);
    const { name } = posix.parse(files.mainPath);
    try {
        const folder = await NewFolder.create(request.parentFolder, name, version.id);
        try {
            const restored = await fill(folder, files, request, options);
            options.signal?.throwIfAborted();
            await folder.complete();
            return restored;
        } catch (error) {
            await folder.discard();
            throw error;
        }
    } catch (error) {
        throw isDiskFull(error) ? diskFull(error) : error;
    }
}

async function fill(folder: NewFolder, files: VersionFiles, request: RestoreRequest, options: RestoreOptions): Promise<Restored> {
    const { documents, signal } = options;
    const { mainPath, projectFiles, assets } = files;
    const daw = dawFor(mainPath);
    const isFile = projectFiles.some(({ path }) => path === mainPath);
    const main = placeIn(folder.partial, mainPath);
    const fetch = new FileFetcher(folder.partial, projectFiles.length + assets.length, request.projectId, options);

    // First, since it tells where the samples were.
    await fetch.all(projectFiles, new Map());
    const project = isFile ? await readFile(main) : null;
    const { contents, unread } = project ? await readProject(daw, project, projectFolder(folder.partial, mainPath), documents) : { contents: null, unread: null };

    const used = (contents?.samples ?? []).flatMap((sample) => (sample.state === "found" ? [sample.file] : []));
    const candidates = [...(await samplesIn(request.reuseFrom ?? [], daw, signal)), ...used];
    const local = await findLocally(candidates, assets, signal);
    await checkSpace(folder.partial, assets, local);
    await fetch.all(assets, local);

    const samples = await keptSamples(files, contents);
    const place = { folder: folder.partial, finalFolder: folder.final, mainPath, documents };
    const corrected = project && (await correctProject({ daw, project, contents, kept: samples.kept, ...place }));
    if (corrected && corrected.project !== project) await writeFile(main, corrected.project, { flush: true });
    return {
        folder: folder.final,
        projectFile: placeIn(folder.final, mainPath),
        projectSha256: isFile ? await sha256OfFile(main) : null,
        daw: files.daw,
        missing: [...new Set(missingSamples(files, contents, samples))],
        uncorrected: [...new Set([...samples.unsure, ...(corrected?.uncorrected ?? [])])],
        unread,
    };
}

/** Where a file of the version goes. Its path was checked; this is what guarantees nothing is written elsewhere. */
function placeIn(folder: string, path: string): string {
    const file = join(folder, ...path.split("/"));
    if (file === folder || !isInside(file, folder)) throw new RestoreError("no_files", "This version has a file outside its folder, so it can't be restored.");
    return file;
}

async function samplesIn(folders: readonly string[], daw: DawModule | null, signal?: AbortSignal): Promise<string[]> {
    if (!daw) return [];
    const found: string[] = [];
    for (const folder of folders) {
        const { files } = await filesAround(folder, { daw, skipOtherProjects: false, max: MAX_FILES, signal });
        found.push(...files.map(({ source }) => source));
    }
    return found;
}

/** Fails before downloading the samples rather than after filling the disk. */
async function checkSpace(folder: string, files: readonly ManifestFile[], local: ReadonlyMap<string, string>): Promise<void> {
    // On a Mac's own disk, copies of a file already there take no space.
    const counted = process.platform === "darwin" ? new Map(files.filter(({ sha256 }) => !local.has(sha256)).map((file) => [file.sha256, file])).values() : files;
    const needed = [...counted].reduce((total, { size_bytes }) => total + size_bytes, 0);
    // Not every disk can tell.
    const free = await statfs(folder).then(({ bavail, bsize }) => bavail * bsize, () => Infinity);
    if (needed > free) throw diskFull();
}

const diskFull = (cause?: unknown) => new RestoreError("disk_full", "There isn't enough space on this disk to restore the version. Free some space and try again.", { cause });

/** Puts the version's files in the new folder, each content downloaded at most once. */
class FileFetcher {
    private done = 0;

    constructor(
        private readonly folder: string,
        private readonly total: number,
        private readonly projectId: string,
        private readonly options: RestoreOptions,
    ) {
        options.onProgress?.(0, total);
    }

    async all(files: readonly ManifestFile[], local: ReadonlyMap<string, string>): Promise<void> {
        const sameContent = [...Map.groupBy(files, ({ sha256 }) => sha256).values()];
        await inParallel(sameContent, DOWNLOADS_AT_ONCE, this.options.signal, async (group, signal) => {
            const [first, ...others] = group.map(({ sha256, size_bytes, path }): Wanted => ({ sha256, size: size_bytes, file: placeIn(this.folder, path) }));
            const source = local.get(first!.sha256);
            await mkdir(dirname(first!.file), { recursive: true });
            if (!source || !(await copyIfSame(source, first!))) await this.download(first!, signal);
            this.progress();
            for (const other of others) {
                await mkdir(dirname(other.file), { recursive: true });
                if (!(await copyIfSame(first!.file, other))) await this.download(other, signal);
                this.progress();
            }
        });
    }

    private download(wanted: Wanted, signal: AbortSignal): Promise<void> {
        const { api, retryDelays = RETRY_DELAYS_MS } = this.options;
        return download(wanted, { api, projectId: this.projectId, signal, retryDelays });
    }

    private progress(): void {
        this.done += 1;
        this.options.onProgress?.(this.done, this.total);
    }
}

/** Runs `work` on every item, a few at a time. The first failure stops the others, and is thrown once they have ended. */
async function inParallel<T>(items: readonly T[], limit: number, cancelled: AbortSignal | undefined, work: (item: T, signal: AbortSignal) => Promise<void>): Promise<void> {
    const failed = new AbortController();
    const signal = AbortSignal.any([failed.signal, ...(cancelled ? [cancelled] : [])]);
    const waiting = items.values();
    const worker = async () => {
        for (const item of waiting) {
            signal.throwIfAborted();
            await work(item, signal);
        }
    };
    const workers = Array.from({ length: limit }, () => worker().catch((error: unknown) => failed.abort(error)));
    await Promise.all(workers);
    signal.throwIfAborted();
}
