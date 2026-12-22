/**
 * Saving a version, in two halves:
 * - `prepareSave` copies the project on this computer (`collect`: which files, `store`: where)
 * - `sendSave` uploads what the server doesn't have, and creates the version
 *
 * Between the two, the user is shown `save.outside` before a project's first
 * upload, and `save.unsaved`. Offline, saves wait in the store.
 */
export { SaveError, type SaveErrorKind } from "./errors";
export { prepareSave, type Prepared, type PrepareOptions, type SaveRequest } from "./prepare";
export { sendSave, type SendOptions } from "./send";
export { SaveStore, type Save } from "./store";
