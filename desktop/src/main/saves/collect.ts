// The files a version of a project is made of: the audio and MIDI files of its
// folder, and the samples it uses from elsewhere on the computer.
import { readFile } from "node:fs/promises";
import { basename, dirname, relative, sep } from "node:path";
import { ProjectReadError, type DawModule, type ProjectSample } from "../daws";
import { SaveError } from "./errors";
import { filesAround, isDisguised, isInside, realPathOf, type FolderFile, type UnsavedFile } from "../files/folderFiles";
import { MAX_FILES, MAX_REFERENCES, type ManifestReference } from "../files/manifest";
import { COLLECTED_FOLDER, SafePaths } from "../files/safePaths";

export { RESTORED_COPY_MARKER, type UnsavedFile } from "../files/folderFiles";

export interface CollectRequest {
    projectFile: string;
    /** The file to read it from: the bytes that are saved. */
    projectCopy: string;
    daw: DawModule;
    /** The user's documents folder. */
    documents: string;
    /** Folders used for everything, such as Downloads: what is beside a project there may have nothing to do with it. */
    sharedFolders?: readonly string[];
    signal?: AbortSignal;
}

export interface CollectedFile {
    /** The file on this computer. */
    source: string;
    /** Where the version keeps it. */
    path: string;
    /** From outside the project's folder: to show before it is first uploaded.
     * A project from someone else can name any audio file of the computer. */
    outside: boolean;
}

export interface Collected {
    dawVersion: string | null;
    /** Why the samples the project uses aren't known, or null. */
    unread: string | null;
    mainPath: string;
    /** Without the project file. */
    files: readonly CollectedFile[];
    /** false: only the samples the project uses, not everything in its folder. */
    wholeFolder: boolean;
    references: readonly ManifestReference[];
    unsaved: readonly UnsavedFile[];
}

interface Contents {
    dawVersion: string | null;
    samples: readonly ProjectSample[];
    unread: string | null;
}

export async function collect(request: CollectRequest): Promise<Collected> {
    const { projectFile, daw, signal } = request;
    const folder = dirname(projectFile);
    const { samples, ...contents } = await readContents(request, folder);
    signal?.throwIfAborted();
    const knowsSamples = daw.samples !== null && contents.unread === null;

    if (!knowsSamples || !(await isShared(folder, request))) {
        const { files, unsaved, tooMany } = await filesAround(folder, { daw, skipOtherProjects: knowsSamples, max: MAX_FILES, signal });
        const arranged = tooMany ? null : await arrange(projectFile, samples, files, signal);
        if (arranged && arranged.files.length < MAX_FILES) {
            return { ...contents, ...arranged, unsaved: [...arranged.unsaved, ...unsaved], wholeFolder: true };
        }
        if (!knowsSamples)
            throw new SaveError(
                "too_many_files",
                `This project's folder holds too much: a version can have ${MAX_FILES} audio and MIDI files. Give the project a folder of its own, with only the files it uses.`,
            );
    }
    const used = await arrange(projectFile, samples, [], signal);
    if (used.files.length < MAX_FILES) return { ...contents, ...used, wholeFolder: false };
    throw new SaveError("too_many_files", `This project uses ${used.files.length} samples: a version can hold ${MAX_FILES} files.`);
}

/** What the project says it uses. A project that can't be read is saved all the same, whatever the reason. */
async function readContents({ daw, projectCopy, documents }: CollectRequest, folder: string): Promise<Contents> {
    if (daw.samples === null) return { dawVersion: null, samples: [], unread: null };
    try {
        const { dawVersion, samples } = await daw.samples.readProject({ project: await readFile(projectCopy), folder, documents });
        if (samples.length <= MAX_REFERENCES) return { dawVersion, samples, unread: null };
        return { dawVersion, samples: [], unread: `The project uses more than ${MAX_REFERENCES} samples.` };
    } catch (error) {
        if (error instanceof ProjectReadError) return { dawVersion: null, samples: [], unread: error.message };
        console.error("Couldn't look for the project's samples:", error);
        return { dawVersion: null, samples: [], unread: "StemHub couldn't read this project." };
    }
}

/** Whether the folder is one where projects, or anything else, are kept side by side. */
async function isShared(folder: string, { daw, documents, sharedFolders = [] }: CollectRequest): Promise<boolean> {
    const real = await realPathOf(folder);
    const shared = await Promise.all([...daw.defaultFolders(documents), documents, ...sharedFolders].map(realPathOf));
    return shared.some((path) => isInside(path, real));
}

/** Gives every file its place in the version, and every sample its file. */
async function arrange(projectFile: string, samples: readonly ProjectSample[], around: readonly FolderFile[], signal?: AbortSignal) {
    const folder = dirname(projectFile);
    const realFolder = await realPathOf(folder);
    const paths = new SafePaths();
    const mainPath = paths.add(basename(projectFile));
    const files: CollectedFile[] = [];
    // By its path on this computer, and by where it really is.
    const placed = new Map<string, string>();

    const place = (source: string, wanted: string): string => {
        const path = paths.add(wanted);
        files.push({ source, path, outside: !isInside(source, realFolder) });
        if (!placed.has(source)) placed.set(source, path);
        return path;
    };
    const placeSample = async (file: string): Promise<string | null> => {
        const source = await realPathOf(file);
        if (isDisguised(file, source)) return null;
        const known = placed.get(file) ?? placed.get(source);
        const path = known ?? place(source, pathInFolder(source, realFolder) ?? pathInFolder(file, folder) ?? `${COLLECTED_FOLDER}/${slashes(basename(file))}`);
        placed.set(file, path);
        return path;
    };

    for (const { path, source } of around) placed.set(fromFolder(folder, path), place(source, path));
    const references: ManifestReference[] = [];
    const unsaved: UnsavedFile[] = [];
    for (const sample of samples) {
        signal?.throwIfAborted();
        if (sample.state === "included") continue;
        const { id, name } = sample;
        const path = sample.state === "found" ? await placeSample(sample.file) : null;
        references.push({ id, name, path });
        if (path === null) unsaved.push({ name, reason: sample.state === "found" ? "unreadable" : sample.state });
    }
    return { mainPath, files, references, unsaved };
}

/** Only "\" of a Windows path separates folders; on macOS it can be part of a name. */
const slashes = (path: string) => (sep === "\\" ? path.replaceAll(sep, "/") : path);
const fromFolder = (folder: string, path: string) => [folder, ...path.split("/")].join(sep);
const pathInFolder = (file: string, folder: string) => (isInside(file, folder) ? slashes(relative(folder, file)) : null);
