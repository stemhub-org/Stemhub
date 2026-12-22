import { stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";
import { sha256OfFile } from "../../files/disk";
import type { CorrectedProject, ProjectContents, ProjectSample, ProjectSource, RestoredProject } from "../daw";
import { dawVersion, nameOf, samplePathsIn, withSamplePaths, type SamplePath } from "./samplePaths";
import { comesWithFl, isNetworkPath, searchSamples, type SampleSearch } from "./sampleSearch";

export async function readProject({ project, folder, documents }: ProjectSource): Promise<ProjectContents> {
    const search = searchSamples(folder, documents);
    const samples = await inTurn(samplePathsIn(project), (sample) => locate(sample, search));
    return { dawVersion: dawVersion(project), samples };
}

async function locate({ id, path, inPlugin }: SamplePath, search: SampleSearch): Promise<ProjectSample> {
    const sample = { id, name: shownName(path), inPlugin };
    if (comesWithFl(path)) return { ...sample, state: "included" };
    const file = (await search.atPath(path)) ?? (await search.byName(path))[0];
    if (file) return { ...sample, state: "found", file };
    return { ...sample, state: isNetworkPath(path) ? "network" : "missing" };
}

const MAX_NAME_LENGTH = 255;

/** Without what a manifest refuses, though macOS allows it. The end is kept: it tells the kind of file. */
const shownName = (path: string): string => nameOf(path).slice(-MAX_NAME_LENGTH).replace(/[/\\:\x00-\x1f\x7f]|\p{Surrogate}/gu, "_");

/**
 * Writes the restored files' full paths where FL would open something else:
 * another sample with the same name, or the original when it has changed since.
 */
export async function correctPaths({ project, folder, mainPath, finalFolder, kept, documents }: RestoredProject): Promise<CorrectedProject> {
    // FL only looks around the project file.
    const search = searchSamples(dirname(join(folder, mainPath)), documents);
    const samples = new Map(samplePathsIn(project).map((sample) => [sample.id, sample]));
    const wrong = await inTurn([...kept], async ([id, path]): Promise<[string, string][]> => {
        const sample = samples.get(id);
        if (!sample) throw new Error(`The project has no sample ${id}.`);
        if (!isInside(folder, join(folder, path))) throw new Error("A sample is outside the project's folder.");
        return (await opensRestored(sample, join(folder, path), search)) ? [] : [[id, join(finalFolder, path)]];
    });
    return withSamplePaths(project, new Map(wrong.flat()));
}

async function opensRestored({ path, inPlugin }: SamplePath, restored: string, search: SampleSearch): Promise<boolean> {
    // FL will look there, but the app doesn't: there is no telling what it will find.
    if (isNetworkPath(path)) return false;
    const original = await search.atPath(path);
    if (original) return sameContents(original, restored);
    // Not known for plugins: each finds its samples its own way.
    if (inPlugin) return false;
    const named = await search.byName(path);
    return named.length === 1 && relative(named[0]!, restored) === "";
}

async function sameContents(original: string, restored: string): Promise<boolean> {
    const { size } = await stat(restored);
    // An original that can't be read is taken for another file: FL may not open it either.
    const sameSize = await stat(original).then((file) => file.size === size, () => false);
    if (!sameSize) return false;
    const hash = await sha256OfFile(restored);
    return sha256OfFile(original).then((originalHash) => originalHash === hash, () => false);
}

const isInside = (folder: string, file: string): boolean => {
    const path = relative(folder, file);
    return path !== "" && !isAbsolute(path) && path.split(/[\\/]/)[0] !== "..";
};

/** One at a time: a project can have thousands of samples, on a slow disk. */
async function inTurn<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = [];
    for (const item of items) results.push(await work(item));
    return results;
}
