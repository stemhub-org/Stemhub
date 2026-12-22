// Manifest v3: the files of one version, as agreed with the backend.
// The rules are its own (backend/src/stemhub/manifest_schemas.py), checked on
// the same examples (backend/contracts/): a save it would refuse never leaves.
import { z } from "zod";

export const MAX_FILES = 1000;
export const MAX_REFERENCES = 2000;
export const MAX_PATH_LENGTH = 255;

const SEGMENT = String.raw`[^/\\:<>"|?*\x00-\x1f\x7f]*[^/\\:<>"|?*\x00-\x1f\x7f. ]`;
const PATH = new RegExp(`^${SEGMENT}(?:/${SEGMENT})*$`);
const RESERVED_BY_WINDOWS = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9\u00b9\u00b2\u00b3])[\s\x85]*(?:\.|$)/i;
const TEXT = /^[^\x00-\x1f\x7f]+$/;

/** Windows opens a device for these names, whatever their extension. */
export const isReservedByWindows = (segment: string): boolean => RESERVED_BY_WINDOWS.test(segment);

/** The same for two paths that macOS or Windows takes for one: case and accent encoding don't count. */
export const pathKey = (path: string): string => path.normalize("NFD").toLowerCase().toUpperCase().normalize("NFC");

/** The folders a path is in, from the top: "a/b/c.wav" gives "a" and "a/b". */
export const foldersOf = (path: string): string[] =>
    path.split("/").slice(0, -1).map((_, index, folders) => folders.slice(0, index + 1).join("/"));

export const manifestPathSchema = z
    .string()
    .max(MAX_PATH_LENGTH)
    .regex(PATH)
    .refine((path) => !path.split("/").some(isReservedByWindows), "A path contains a name reserved by Windows")
    .refine((path) => !/\p{Surrogate}/u.test(path), "A path contains half a character");

const fileSchema = z.strictObject({
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    size_bytes: z.int().min(0),
    path: manifestPathSchema,
});

const referenceSchema = z.strictObject({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,32}$/),
    name: z.string().max(255).regex(/^(?:(?!\p{Surrogate})[^/\\:\x00-\x1f\x7f])+$/u),
    /** null: missing when the project was saved. */
    path: manifestPathSchema.nullable(),
});

const manifestShape = z.strictObject({
    manifest_version: z.literal(3),
    daw: z.strictObject({
        name: z.string().max(50).regex(TEXT).regex(/\S/),
        version: z.string().max(50).regex(TEXT).nullable().default(null),
    }),
    main_path: manifestPathSchema,
    project_files: z.array(fileSchema).min(1).max(MAX_FILES),
    assets: z.array(fileSchema).max(MAX_FILES),
    references: z.array(referenceSchema).max(MAX_REFERENCES),
});

export type Manifest = z.infer<typeof manifestShape>;
export type ManifestFile = z.infer<typeof fileSchema>;
export type ManifestReference = z.infer<typeof referenceSchema>;

export const filesOf = (manifest: Manifest): ManifestFile[] => [...manifest.project_files, ...manifest.assets];

/** What doesn't fit together in a manifest whose every field is right. */
function* problemsOf(manifest: Manifest): Generator<string> {
    const paths = filesOf(manifest).map(({ path }) => path);
    if (paths.length > MAX_FILES) yield `A version has at most ${MAX_FILES} files`;
    const keys = new Set(paths.map(pathKey));
    if (keys.size !== paths.length) yield "Two files have the same path";
    if ([...keys].some((key) => foldersOf(key).some((folder) => keys.has(folder)))) yield "A file has the path of a folder";
    const main = manifest.main_path;
    const isProjectFile = manifest.project_files.some(({ path }) => path === main);
    if (!isProjectFile && !manifest.project_files.every(({ path }) => path.startsWith(`${main}/`)))
        yield "main_path is neither a project file nor the folder of all of them";
    if (new Set(manifest.references.map(({ id }) => id)).size !== manifest.references.length) yield "Two references have the same id";
    const known = new Set(paths);
    if (manifest.references.some(({ path }) => path !== null && !known.has(path))) yield "A reference has the path of no file of the version";
}

export const manifestSchema = manifestShape.superRefine((manifest, context) => {
    for (const message of problemsOf(manifest)) context.addIssue({ code: "custom", message });
});
