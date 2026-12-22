import type { DawModule } from "./daw";

/** Its projects are saved and restored with the files of their folder. */
export const ABLETON_LIVE: DawModule = {
    name: "Ableton Live",
    projectExtensions: [".als"],
    backupFolders: ["backup"],
    // Live has no usual place: it asks for one.
    defaultFolders: () => [],
    samples: null,
};
