// The DAWs the app knows. To add one: write its module, and list it here.
import { win32 } from "node:path";
import { ABLETON_LIVE } from "./abletonLive";
import type { DawModule } from "./daw";
import { FL_STUDIO } from "./flStudio";

export * from "./daw";

export const DAWS: readonly DawModule[] = [FL_STUDIO, ABLETON_LIVE];

export const projectExtensions = (): string[] => DAWS.flatMap((daw) => daw.projectExtensions);

/** The DAW whose project this file is, by its extension. */
export function dawFor(file: string): DawModule | null {
    // Windows' rules also split paths written with "/".
    const { base, ext } = win32.parse(file);
    // "._Song.flp" is what macOS writes beside Song.flp on some drives: not a project.
    if (base.startsWith(".")) return null;
    return DAWS.find((daw) => daw.projectExtensions.includes(ext.toLowerCase())) ?? null;
}

/**
 * Opens a project in its DAW: the application the computer opens such files with.
 * `openPath` is Electron's: it gives an error message, or "".
 */
export async function openProject(file: string, openPath: (file: string) => Promise<string>): Promise<void> {
    const daw = dawFor(file);
    // Anything else could be a program.
    if (!daw) throw new Error("This file is not a project StemHub can open.");
    const failure = await openPath(file);
    if (failure) throw new Error(`${daw.name} didn't open the project. Check that it is installed on this computer.`, { cause: failure });
}
