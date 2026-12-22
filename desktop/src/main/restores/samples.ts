// What a restored project uses, and making it open the files restored with it.
import { dirname, join, posix } from "node:path";
import { ProjectReadError, type DawModule, type ProjectContents, type ProjectSample } from "../daws";
import { pathKey } from "../files/manifest";
import { isOneOf } from "./localFiles";
import type { VersionFiles } from "./versionFiles";

/** What the project uses. null: not known, and `unread` says why, unless the DAW's projects are never read. */
export interface ReadProject {
    contents: ProjectContents | null;
    unread: string | null;
}

const UNREAD = "StemHub couldn't read this project.";

const reasonOf = (error: unknown): string => {
    if (error instanceof ProjectReadError) return error.message;
    // A restore never depends on understanding the project.
    console.error("Couldn't look for the project's samples:", error);
    return UNREAD;
};

export async function readProject(daw: DawModule | null, project: Uint8Array, folder: string, documents: string): Promise<ReadProject> {
    if (!daw?.samples) return { contents: null, unread: null };
    try {
        return { contents: await daw.samples.readProject({ project, folder, documents }), unread: null };
    } catch (error) {
        return { contents: null, unread: reasonOf(error) };
    }
}

interface KeptSamples {
    /** Which file of the version each sample is, by the sample's id. */
    kept: ReadonlyMap<string, string>;
    /** The names of those that may be another file, or can't be told from others. */
    unsure: readonly string[];
}

/** Which file each sample is. */
export function keptSamples(files: VersionFiles, contents: ProjectContents | null): Promise<KeptSamples> | KeptSamples {
    if (contents === null) return { kept: new Map(), unsure: [] };
    return files.savedNames ? keptByName(files, files.savedNames, contents.samples) : keptByReference(files, contents.samples);
}

/** The app writes in the version which file each sample is. */
function keptByReference({ references }: VersionFiles, samples: readonly ProjectSample[]): KeptSamples {
    const names = new Map(samples.map(({ id, name }) => [id, name]));
    const kept = new Map<string, string>();
    const unsure: string[] = [];
    for (const { id, name, path } of references) {
        if (path === null) continue;
        // Another app version may have numbered the samples in its own way.
        if (names.get(id) === name) kept.set(id, path);
        else unsure.push(name);
    }
    return { kept, unsure };
}

/** The plugin doesn't, and left out the samples from outside the folder: only names can tell. */
async function keptByName({ projectFiles, assets }: VersionFiles, savedNames: ReadonlyMap<string, string>, samples: readonly ProjectSample[]): Promise<KeptSamples> {
    const filesByName = Map.groupBy([...projectFiles, ...assets], ({ path }) => pathKey(savedNames.get(path)!));
    const kept = new Map<string, string>();
    const unsure: string[] = [];
    for (const sample of samples) {
        const files = filesByName.get(pathKey(sample.name)) ?? [];
        if (sample.state === "included" || files.length === 0) continue;
        // The DAW opens the file still at its place. With other contents, it changed since, or was never in the version.
        if (sample.state === "found") {
            if (!(await isOneOf(sample.file, files))) unsure.push(sample.name);
        } else if (files.length === 1) kept.set(sample.id, files[0]!.path);
        else unsure.push(sample.name);
    }
    return { kept, unsure };
}

const isElsewhere = ({ state }: ProjectSample) => state === "found" || state === "included";

/** The samples neither in the version nor on this computer: saving the project without them can lose their paths. */
export function missingSamples({ references }: VersionFiles, contents: ProjectContents | null, { kept, unsure }: KeptSamples): string[] {
    if (contents === null) return references.filter(({ path }) => path === null).map(({ name }) => name);
    return contents.samples.filter((sample) => !kept.has(sample.id) && !unsure.includes(sample.name) && !isElsewhere(sample)).map(({ name }) => name);
}

export interface CorrectRequest {
    daw: DawModule | null;
    project: Uint8Array;
    contents: ProjectContents | null;
    folder: string;
    finalFolder: string;
    mainPath: string;
    kept: ReadonlyMap<string, string>;
    documents: string;
}

export interface Corrected {
    /** The bytes given, unless the DAW would open other samples than the restored ones. */
    project: Uint8Array;
    /** The names of the samples it may not open, or may take for others. */
    uncorrected: readonly string[];
}

export async function correctProject({ daw, contents, ...restored }: CorrectRequest): Promise<Corrected> {
    const { project, kept } = restored;
    if (!daw?.samples || contents === null || kept.size === 0) return { project, uncorrected: [] };
    const namesOf = (ids: Iterable<string>) => {
        const wanted = new Set(ids);
        return contents.samples.filter(({ id }) => wanted.has(id)).map(({ name }) => name);
    };
    try {
        const corrected = await daw.samples.correctPaths(restored);
        return { project: corrected.project, uncorrected: namesOf(corrected.uncorrected) };
    } catch (error) {
        // A restore never depends on understanding the project.
        console.error("Couldn't correct the project's sample paths:", error);
        return { project, uncorrected: namesOf(kept.keys()) };
    }
}

/** The folder the DAW looks for samples in: the project file's. */
export const projectFolder = (folder: string, mainPath: string) => dirname(join(folder, ...mainPath.split(posix.sep)));
