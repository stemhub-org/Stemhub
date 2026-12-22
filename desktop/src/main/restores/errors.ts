/**
 * Why a version couldn't be restored on this computer:
 * - no_files: a version from before StemHub kept its files, or whose list can't be read
 * - app_too_old: saved by a newer app
 * - damaged_file: the server gave other bytes than those saved
 * - disk_full: no room for the version
 * - folder_unwritable: the folder to restore in can't be written to
 * - folder_taken: something else took the new folder's name meanwhile
 */
export type RestoreErrorKind = "no_files" | "app_too_old" | "damaged_file" | "disk_full" | "folder_unwritable" | "folder_taken";

export class RestoreError extends Error {
    constructor(
        readonly kind: RestoreErrorKind,
        message: string,
        options?: ErrorOptions,
    ) {
        super(message, options);
        this.name = "RestoreError";
    }
}
