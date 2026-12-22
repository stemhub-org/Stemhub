/**
 * Restoring a version, in a new folder: the user's files are never touched.
 * - `versionFiles`: what the version holds, saved by the app or by the plugin
 * - `download`, `localFiles`: each file, from the server or from this computer, checked
 * - `samples`: makes the project open the samples restored with it, through its DAW's module
 * - `newFolder`: the folder, hidden until it is complete
 */
export { RestoreError, type RestoreErrorKind } from "./errors";
export { restoreVersion, type Restored, type RestoreOptions, type RestoreRequest } from "./restore";
