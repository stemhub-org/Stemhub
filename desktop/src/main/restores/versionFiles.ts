// The files of a saved version, whichever program saved it: the app (manifest
// v3) or the plugin (v1 and v2, described in docs/content-addressed-storage.md).
import { posix } from "node:path";
import { z } from "zod";
import { PARTIAL_COPY_MARKER, RESTORED_COPY_MARKER } from "../files/folderFiles";
import { manifestSchema, MAX_FILES, type ManifestFile, type ManifestReference } from "../files/manifest";
import { SafePaths } from "../files/safePaths";
import { RestoreError } from "./errors";

const APP_MANIFEST_VERSION = 3;

export interface VersionFiles {
    daw: { name: string | null; version: string | null };
    /** What the DAW opens. */
    mainPath: string;
    projectFiles: readonly ManifestFile[];
    assets: readonly ManifestFile[];
    /** What the project uses, and which file it is. Always empty for the plugin's versions. */
    references: readonly ManifestReference[];
    /** For the plugin's versions, which don't say what the project uses:
     * the name each file had when it was saved, by its path here. */
    savedNames: ReadonlyMap<string, string> | null;
}

const sha256 = z.string().toLowerCase().regex(/^[0-9a-f]{64}$/);
const size_bytes = z.int().min(0);
const source_daw = z.string().nullish();
const v1File = z.object({ sha256, size_bytes, filename: z.string().min(1) }).transform(({ filename, ...file }) => ({ ...file, path: filename }));
const v2File = z.object({ sha256, size_bytes, path: z.string().min(1) });

const pluginManifest = z.union([
    z.object({ manifest_version: z.literal(1), source_daw, project_file: v1File, tracks: z.array(v1File).max(MAX_FILES).default([]) })
        .transform(({ tracks, ...rest }) => ({ ...rest, assets: tracks })),
    z.object({ manifest_version: z.literal(2), source_daw, project_file: v2File, assets: z.array(v2File).max(MAX_FILES).default([]) }),
]);

const versionOf = (stored: unknown): number => {
    const parsed = z.object({ manifest_version: z.number().default(1) }).safeParse(stored);
    return parsed.success ? parsed.data.manifest_version : 0;
};

/** Reads a version's `manifest_json`, as the server gives it. */
export function readVersionFiles(stored: unknown): VersionFiles {
    const version = versionOf(stored);
    if (version > APP_MANIFEST_VERSION)
        throw new RestoreError("app_too_old", "This version was saved by a newer StemHub. Update the app to restore it.");
    const files = version === APP_MANIFEST_VERSION ? fromApp(stored) : fromPlugin(stored);
    if (files && ![...files.projectFiles, ...files.assets].some(takesMarker)) return files;
    throw new RestoreError("no_files", "This version's list of files can't be read, so it can't be restored.");
}

/** The app writes these files itself: no save has them. */
const takesMarker = ({ path }: ManifestFile) =>
    path.toLowerCase().split("/").some((segment) => segment === RESTORED_COPY_MARKER || segment === PARTIAL_COPY_MARKER);

function fromApp(stored: unknown): VersionFiles | null {
    const { data } = manifestSchema.safeParse(stored);
    if (!data) return null;
    const { daw, main_path: mainPath, project_files: projectFiles, assets, references } = data;
    return { daw, mainPath, projectFiles, assets, references, savedNames: null };
}

/** The plugin's paths may not work on this computer, or two be the same: those are renamed. */
function fromPlugin(stored: unknown): VersionFiles | null {
    const { data } = pluginManifest.safeParse(typeof stored === "object" ? { manifest_version: 1, ...stored } : stored);
    if (!data) return null;
    const paths = new SafePaths();
    const savedNames = new Map<string, string>();
    const place = (file: ManifestFile): ManifestFile => {
        const path = paths.add(file.path);
        savedNames.set(path, posix.basename(file.path));
        return { ...file, path };
    };
    const project = place(data.project_file);
    // The same file listed twice is one file.
    const listed = new Set([keyOf(data.project_file)]);
    const assets = data.assets.filter((file) => !listed.has(keyOf(file)) && listed.add(keyOf(file)));
    return {
        daw: { name: data.source_daw ?? null, version: null },
        mainPath: project.path,
        projectFiles: [project],
        assets: assets.map(place),
        references: [],
        savedNames,
    };
}

const keyOf = ({ sha256, path }: ManifestFile) => `${sha256} ${path}`;
