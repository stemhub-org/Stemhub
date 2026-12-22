/**
 * What the app needs from a DAW. Everything specific to one lives in its own
 * module, listed in `index.ts`; the rest of the app only knows this file.
 */
export interface DawModule {
    /** As the backend knows it (backend/src/stemhub/daws), and as shown. */
    readonly name: string;
    /** Lowercase, with the dot. */
    readonly projectExtensions: readonly string[];
    /** Lowercase names of the folders the DAW fills by itself: never saved. */
    readonly backupFolders: readonly string[];
    /** Where its projects usually are, in the user's documents folder. They may not exist. */
    defaultFolders(documents: string): readonly string[];
    /** null while the app can save its projects, but not look inside them. */
    readonly samples: SampleSupport | null;
}

/**
 * The samples a project uses. Both throw a ProjectReadError for a project they
 * can't read, such as one from a newer DAW: it is still saved and restored,
 * with the files of its folder.
 */
export interface SampleSupport {
    readProject(source: ProjectSource): Promise<ProjectContents>;
    /** Makes a restored project open the samples restored with it. */
    correctPaths(restored: RestoredProject): Promise<CorrectedProject>;
}

export interface ProjectSource {
    /** The project file's bytes. */
    project: Uint8Array;
    /** The folder the project file is in. */
    folder: string;
    /** The user's documents folder. */
    documents: string;
}

export interface ProjectContents {
    /** The DAW version that saved the project, as the DAW writes it. */
    dawVersion: string | null;
    samples: readonly ProjectSample[];
}

export type ProjectSample = {
    /** Which sample of these exact project bytes it is; fits a manifest reference's id. */
    id: string;
    /** The file's name, to show; fits a manifest reference's name. */
    name: string;
    /** Used by a plugin rather than by the DAW: its path can be read, not corrected. */
    inPlugin: boolean;
} & (
    | { state: "found"; file: string }
    /** Comes with the DAW: everyone who has it has the sample. */
    | { state: "included" }
    /** On another computer of the network, by a path the app doesn't follow:
     * the project may come from someone else, who would choose what is contacted. */
    | { state: "network" }
    | { state: "missing" }
);

export interface RestoredProject {
    /** The project file's bytes, as they were saved. */
    project: Uint8Array;
    /** Where the files are now, all of them. */
    folder: string;
    /** The project file in that folder, as in the manifest. */
    mainPath: string;
    /** Where the folder will be when the project is opened: a new place, with nothing there yet. */
    finalFolder: string;
    /** Where each sample is in the folder, by id: a relative path with "/". */
    kept: ReadonlyMap<string, string>;
    /** The user's documents folder. */
    documents: string;
}

export interface CorrectedProject {
    /** The bytes given, unless the DAW would have opened another file than the restored one. */
    project: Uint8Array;
    /** The ids of the samples the DAW may not open, or may take for others: to tell the user. */
    uncorrected: readonly string[];
}

export class ProjectReadError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ProjectReadError";
    }
}
