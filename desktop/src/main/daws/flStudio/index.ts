/**
 * FL Studio. How its files work: docs/fl-studio-format.md.
 * - `flpEvents`: a project file's events, and changing some without touching the rest
 * - `samplePaths`: the paths a project holds
 * - `sampleSearch`: the file FL opens for a path
 * - `samples`: the two together, for a save and for a restore
 */
import { join } from "node:path";
import type { DawModule } from "../daw";
import { correctPaths, readProject } from "./samples";
import { userDataFolder } from "./sampleSearch";

export const FL_STUDIO: DawModule = {
    name: "FL Studio",
    projectExtensions: [".flp"],
    // Autosaves, and the previous file of each save.
    backupFolders: ["backup"],
    defaultFolders: (documents) => [join(userDataFolder(documents), "Projects")],
    samples: { readProject, correctPaths },
};
