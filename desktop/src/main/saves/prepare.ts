// A save, first half: everything it needs is copied on this computer, so it can
// be sent now or later, whatever happens to the project meanwhile.
import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { dawFor } from "../daws";
import { collect, type Collected, type CollectedFile, type UnsavedFile } from "./collect";
import { FileUnreadable, SaveError } from "./errors";
import type { ManifestFile } from "../files/manifest";
import type { AddFile, Copy, Save, SaveStore } from "./store";

const MAX_MESSAGE_LENGTH = 500;

export interface SaveRequest {
    projectFile: string;
    /** The user saving. */
    account: string;
    projectId: string;
    branchId: string;
    /** The branch's latest version as the app knows it. */
    headVersionId: string | null;
    /** The version the project file comes from. */
    parentVersionId: string | null;
    message: string | null;
    /** The samples from outside the project's folder that the user already agreed to upload. */
    approvedOutside?: readonly string[];
}

export interface PrepareOptions {
    store: SaveStore;
    documents: string;
    sharedFolders?: readonly string[];
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
}

export interface Prepared {
    save: Save;
    /** false: only the samples the project uses, not everything in its folder. */
    wholeFolder: boolean;
    /** Why the samples the project uses aren't known, or null. */
    unread: string | null;
}

/** Copies the project as it is now. Nothing is sent. */
export async function prepareSave(request: SaveRequest, options: PrepareOptions): Promise<Prepared> {
    const { projectFile } = request;
    const { store, documents, sharedFolders, signal, onProgress } = options;
    const daw = dawFor(projectFile);
    if (!daw) throw new SaveError("not_a_project", `${basename(projectFile)} is not a project StemHub can save.`);

    return store.collect(
        async (add) => {
            const project = await copyProject(projectFile, add);
            signal?.throwIfAborted();
            // Read from the copy: the samples listed are those of the bytes saved.
            const collected = await collect({ projectFile, projectCopy: store.fileOf(project.sha256), daw, documents, sharedFolders, signal });
            const copied = await copyFiles(collected.files, add, { signal, onProgress });
            const save = saveOf(request, daw.name, collected, project, copied);
            return { save, wholeFolder: collected.wholeFolder, unread: collected.unread };
        },
        ({ save }) => save,
    );
}

async function copyProject(projectFile: string, add: AddFile): Promise<Copy> {
    try {
        return await add(projectFile);
    } catch (cause) {
        if (!(cause instanceof FileUnreadable)) throw cause;
        throw new SaveError("project_unreadable", `${basename(projectFile)} can't be read. Check that it is still there.`, { cause });
    }
}

interface CopiedFiles {
    assets: ManifestFile[];
    /** The paths of the files that couldn't be read. */
    unreadable: Set<string>;
}

async function copyFiles(
    files: readonly CollectedFile[],
    add: AddFile,
    { signal, onProgress }: Pick<PrepareOptions, "signal" | "onProgress">,
): Promise<CopiedFiles> {
    const assets: ManifestFile[] = [];
    const unreadable = new Set<string>();
    for (const [index, { source, path }] of files.entries()) {
        signal?.throwIfAborted();
        onProgress?.(index, files.length);
        try {
            const { sha256, size } = await add(source);
            assets.push({ sha256, size_bytes: size, path });
        } catch (error) {
            // One sample the computer can't read doesn't stop the save, but the user is told.
            if (!(error instanceof FileUnreadable)) throw error;
            unreadable.add(path);
        }
    }
    signal?.throwIfAborted();
    onProgress?.(files.length, files.length);
    return { assets, unreadable };
}

/** Counted in whole characters, as the server does. */
const messageOf = (message: string | null) => Array.from(message?.trim() ?? "").slice(0, MAX_MESSAGE_LENGTH).join("").trim() || null;

function saveOf(request: SaveRequest, dawName: string, collected: Collected, project: Copy, { assets, unreadable }: CopiedFiles): Save {
    const { mainPath, dawVersion, files, references } = collected;
    const isSaved = (path: string) => !unreadable.has(path);
    const unsaved: UnsavedFile[] = [
        ...collected.unsaved,
        ...files.filter(({ path }) => !isSaved(path)).map(({ source }) => ({ name: basename(source), reason: "unreadable" as const })),
    ];
    const outside = files.filter((file) => file.outside && isSaved(file.path)).map(({ path, source }) => ({ path, source }));
    const approved = new Set(request.approvedOutside);
    return {
        format: 1,
        account: request.account,
        project_id: request.projectId,
        branch_id: request.branchId,
        project_file: request.projectFile,
        created_at: new Date().toISOString(),
        version: {
            // Chosen here: sending the save twice makes one version.
            version_id: randomUUID(),
            expected_head_version_id: request.headVersionId,
            parent_version_id: request.parentVersionId,
            message: messageOf(request.message),
            manifest: {
                manifest_version: 3,
                daw: { name: dawName, version: dawVersion },
                main_path: mainPath,
                project_files: [{ sha256: project.sha256, size_bytes: project.size, path: mainPath }],
                assets,
                references: references.map((reference) => ({
                    ...reference,
                    path: reference.path !== null && isSaved(reference.path) ? reference.path : null,
                })),
            },
        },
        outside,
        approved: outside.every(({ source }) => approved.has(source)),
        own_branch: null,
        unsaved,
    };
}
