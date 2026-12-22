// The file FL Studio opens for a sample path, as tried in FL itself:
// docs/fl-studio-format.md, "How FL finds a sample that has moved".
import { readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { isSample, nameOf, partsOf } from "./samplePaths";

/** FL's own folders, wherever it is installed: its library, and the samples of its plugins. */
const COMES_WITH_FL = /^%FLStudio(?:Factory)?Data%|[\\/]Plugins[\\/]Fruity[\\/]|[\\/]FL Studio[^\\/]*\.app[\\/]Contents[\\/]/i;
const USER_DATA = /^%FLStudioUserData%[\\/]+/i;

export const comesWithFl = (path: string): boolean => COMES_WITH_FL.test(path);

export const userDataFolder = (documents: string): string => join(documents, "Image-Line", "FL Studio");

/** On another computer of the network, in Windows' way: \\NAS\kick.wav. */
export const isNetworkPath = (path: string): boolean => /^[\\/]{2}/.test(path);

/**
 * The path on this computer, or null: relative (FL never follows those), or
 * written by the other system. Windows would take "/Users/me/kick.wav" for a
 * place on its current drive. Network paths aren't followed either: Windows
 * sends the user's sign-in to the computer they name.
 */
export function fullPath(path: string, documents: string, platform: NodeJS.Platform = process.platform): string | null {
    if (USER_DATA.test(path)) {
        const parts = path.replace(USER_DATA, "").split(/[\\/]/);
        return parts.includes("..") ? null : join(userDataFolder(documents), ...parts);
    }
    const isFull = platform === "win32" ? /^[A-Za-z]:[\\/]/.test(path) : path.startsWith("/");
    return isFull ? path : null;
}

/** Names are the same for FL whatever their case, and however their accents are written. */
const nameKey = (name: string) => name.normalize("NFC").toLowerCase();

export interface SampleSearch {
    /** The file at the path itself. FL opens it first. */
    atPath(path: string): Promise<string | null>;
    /** Failing that, the files with its name in the project's folder: the likeliest first.
     * FL opens one of them, and with several there is no telling which. */
    byName(path: string): Promise<readonly string[]>;
}

export function searchSamples(folder: string, documents: string): SampleSearch {
    // Listed once, and only if a sample isn't at its path: the folder can be large.
    let listing: Promise<Map<string, string[]>> | undefined;
    return {
        async atPath(path) {
            const file = fullPath(path, documents);
            // Only samples: the project, and its paths, may come from someone else.
            return file && isSample(file) && (await isFile(file)) ? file : null;
        },
        async byName(path) {
            if (!isSample(path)) return [];
            listing ??= listSamples(folder);
            const files = (await listing).get(nameKey(nameOf(path))) ?? [];
            const folders = foldersOf(path);
            const likeness = new Map(files.map((file) => [file, sharedEnd(folders, foldersOf(relative(folder, file)))]));
            return files.toSorted((a, b) => likeness.get(b)! - likeness.get(a)! || (a < b ? -1 : 1));
        },
    };
}

const foldersOf = (path: string): string[] => partsOf(path).slice(0, -1).map(nameKey);

/** How many folders two paths have in common, from the file up. */
function sharedEnd(a: readonly string[], b: readonly string[]): number {
    let count = 0;
    while (count < Math.min(a.length, b.length) && a.at(-1 - count) === b.at(-1 - count)) count += 1;
    return count;
}

/** Every sample under a folder, by name. Folders starting with a dot are left out, as FL does. */
async function listSamples(root: string): Promise<Map<string, string[]>> {
    const byName = new Map<string, string[]>();
    const folders = [root];
    for (let folder = folders.pop(); folder !== undefined; folder = folders.pop()) {
        for (const entry of await entriesOf(folder)) {
            const path = join(folder, entry.name);
            if (entry.isDirectory() && !entry.name.startsWith(".")) folders.push(path);
            else if (entry.isFile() && isSample(entry.name)) {
                const key = nameKey(entry.name);
                const sameName = byName.get(key);
                if (sameName) sameName.push(path);
                else byName.set(key, [path]);
            }
        }
    }
    return byName;
}

/** Nothing for a folder that can't be opened: FL finds nothing in it either. */
const entriesOf = (folder: string) => readdir(folder, { withFileTypes: true }).catch(() => []);

const isFile = async (path: string): Promise<boolean> => (await stat(path).catch(() => null))?.isFile() ?? false;
