// The paths a version keeps its files at. They must work on macOS and on
// Windows, whichever the files come from: what one of them refuses is renamed.
import { posix } from "node:path";
import { foldersOf, isReservedByWindows, MAX_PATH_LENGTH, pathKey } from "./manifest";

/** Where the files from outside the project's folder go. */
export const COLLECTED_FOLDER = "Samples/Collected";

const REFUSED = /[/\\:<>"|?*\x00-\x1f\x7f]|\p{Surrogate}/gu;
/** Leaves room for a name after the folders. */
const MAX_FOLDERS_LENGTH = 180;
const MAX_EXTENSION_LENGTH = 16;

/** A name both systems accept, for a file or a folder. */
export function safeSegment(segment: string): string {
    const allowed = segment.replace(REFUSED, "_").replace(/[. ]$/, "_");
    return isReservedByWindows(allowed) ? `_${allowed}` : allowed;
}

/** The name, numbered from the second copy on ("kick 2.wav"), and cut to `max` characters. */
function numbered(name: string, copy: number, max: number): string {
    const parsed = posix.parse(name);
    const [stem, extension] = parsed.ext.length > MAX_EXTENSION_LENGTH ? [name, ""] : [parsed.name, parsed.ext];
    const end = (copy > 1 ? ` ${copy}` : "") + extension;
    if (stem.length + end.length <= max) return stem + end;
    // The cut may fall inside a character, or leave a space or a dot at the end.
    return (stem.slice(0, max - end.length).replace(/\p{Surrogate}|[. ]+$/gu, "") || "_") + end;
}

/** Gives each file of a version a path of its own. */
export class SafePaths {
    private readonly files = new Set<string>();
    private readonly folders = new Set<string>();

    /** The path to use for the file at `path`, a relative one with "/". */
    add(path: string): string {
        const segments = path.normalize("NFC").split("/").filter(Boolean).map(safeSegment);
        const name = segments.pop() ?? "_";
        const wanted = this.folderFor(segments);
        const folder = wanted.length > MAX_FOLDERS_LENGTH ? this.folderFor(COLLECTED_FOLDER.split("/")) : wanted;
        const start = folder && `${folder}/`;
        for (let copy = 1; ; copy += 1) {
            const candidate = start + numbered(name, copy, MAX_PATH_LENGTH - start.length);
            const key = pathKey(candidate);
            if (this.files.has(key) || this.folders.has(key)) continue;
            this.files.add(key);
            for (const parent of foldersOf(key)) this.folders.add(parent);
            return candidate;
        }
    }

    /** The folder, renamed where a file already has its path. */
    private folderFor(segments: readonly string[]): string {
        return segments.reduce((parent, segment) => {
            const start = parent && `${parent}/`;
            for (let copy = 1; ; copy += 1) {
                const candidate = start + segment + (copy > 1 ? ` ${copy}` : "");
                if (!this.files.has(pathKey(candidate))) return candidate;
            }
        }, "");
    }
}
