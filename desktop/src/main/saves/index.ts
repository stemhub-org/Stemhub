/**
 * Saving a version. `SaveQueue` is the way in; it runs the two halves of every save:
 * - `prepareSave` copies the project on this computer (`collect`: which files, `store`: where)
 * - `sendSave` uploads what the server doesn't have, and creates the version
 *
 * Between the two, a save waits: for the network, for a sign-in, or for the user
 * to see the samples taken from outside the project's folder (`save.outside`).
 */
export { SaveError, type SaveErrorKind } from "./errors";
export { prepareSave, type Prepared, type PrepareOptions, type SaveRequest } from "./prepare";
export { SaveQueue, type NewSave, type QueuedSave, type QueuedState, type QueueOptions, type Sent, type SignedIn } from "./queue";
export { sendSave, type SendOptions } from "./send";
export { SaveStore, type Save } from "./store";
