// The audio and MIDI files around a project.
import type { Dirent } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import { basename, extname, isAbsolute, join, relative, sep } from "node:path";
import type { DawModule } from "../daws";

/** In a folder StemHub restored a version to, which a save from around it leaves out. The plugin's name for it. */
export const RESTORED_COPY_MARKER = ".stemhub-restored";
/** In a folder being restored, to know it is the app's own if a crash leaves it there. */
export const PARTIAL_COPY_MARKER = ".stemhub-partial";

const SAVED_EXTENSIONS = new Set([".wav", ".mp3", ".flac", ".ogg", ".aiff", ".aif", ".m4a", ".mid", ".midi"]);
/** A folder with more than this isn't a project's: no use in reading a whole disk. */
const MAX_ENTRIES = 100_000;

/** Where a file really is, links followed; the path itself if that can't be told. */
export const realPathOf = (path: string): Promise<string> => realpath(path).catch(() => path);

export function isInside(path: string, folder: string): boolean {
    const way = relative(folder, path);
    return way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

export interface FolderFile {
    /** From the project's folder, with "/". */
    path: string;
    /** The file itself, links followed. */
    source: string;
}

export interface UnsavedFile {
    name: string;
    /** network: on another computer, by a path the app doesn't follow. */
    reason: "missing" | "network" | "unreadable";
}

export interface FolderFiles {
    /** Sorted by path. */
    files: readonly FolderFile[];
    /** The folders that couldn't be opened, and the links that lead nowhere. */
    unsaved: readonly UnsavedFile[];
    /** There are more files than `max`: `files` holds only some. */
    tooMany: boolean;
}

export interface FolderRules {
    daw: Pick<DawModule, "projectExtensions" | "backupFolders">;
    /** Leave out the subfolders that hold a project of their own. */
    skipOtherProjects: boolean;
    max: number;
    signal?: AbortSignal;
}

interface Folder {
    /** From the project's folder, with "/"; "" for that one. */
    path: string;
    source: string;
}

/** Links in a project from someone else could pass any file off as a sample: "loop.wav", leading to a private key. */
export const isDisguised = (path: string, source: string): boolean => extname(path).toLowerCase() !== extname(source).toLowerCase();

const isSaved = (name: string) => SAVED_EXTENSIONS.has(extname(name).toLowerCase());
const isHidden = (name: string) => name.startsWith(".");

/** Links are followed. null: neither a file nor a folder. */
async function kindOf(entry: Dirent, source: string): Promise<"file" | "folder" | "broken link" | null> {
    const kind = entry.isSymbolicLink() ? await stat(source).catch(() => null) : entry;
    if (kind === null) return "broken link";
    if (kind.isDirectory()) return "folder";
    return kind.isFile() ? "file" : null;
}

export async function filesAround(root: string, rules: FolderRules): Promise<FolderFiles> {
    const { daw, skipOtherProjects, max, signal } = rules;
    const files: FolderFile[] = [];
    const unsaved: UnsavedFile[] = [];
    // Links can lead back to a folder already read.
    const seen = new Set<string>();
    let entryCount = 0;

    const isProject = (name: string) => !isHidden(name) && daw.projectExtensions.includes(extname(name).toLowerCase());
    const isLeftOut = (entries: readonly Dirent[]) =>
        entries.some(({ name }) => name === RESTORED_COPY_MARKER || (skipOtherProjects && isProject(name)));

    const folders: Folder[] = [{ path: "", source: await realPathOf(root) }];
    for (let folder = folders.pop(); folder !== undefined; folder = folders.pop()) {
        signal?.throwIfAborted();
        if (seen.has(folder.source)) continue;
        seen.add(folder.source);
        const entries = await readdir(folder.source, { withFileTypes: true }).catch(() => null);
        if (entries === null) unsaved.push({ name: folder.path || basename(root), reason: "unreadable" });
        if (entries === null || (folder.path !== "" && isLeftOut(entries))) continue;
        entryCount += entries.length;

        for (const entry of entries) {
            if (isHidden(entry.name)) continue;
            const path = folder.path ? `${folder.path}/${entry.name}` : entry.name;
            const source = join(folder.source, entry.name);
            const kind = await kindOf(entry, source);
            const real = entry.isSymbolicLink() ? await realPathOf(source) : source;
            if (kind === "folder" && !daw.backupFolders.includes(entry.name.toLowerCase())) folders.push({ path, source: real });
            // A link without extension was likely one to a folder.
            if (kind === "broken link" && (isSaved(path) || extname(path) === "")) unsaved.push({ name: entry.name, reason: "missing" });
            if (kind !== "file" || !isSaved(path)) continue;
            if (isDisguised(path, real)) unsaved.push({ name: entry.name, reason: "unreadable" });
            else files.push({ path, source: real });
        }
        if (files.length > max || entryCount > MAX_ENTRIES) return { files, unsaved, tooMany: true };
    }
    return { files: files.toSorted((a, b) => (a.path < b.path ? -1 : 1)), unsaved, tooMany: false };
}
