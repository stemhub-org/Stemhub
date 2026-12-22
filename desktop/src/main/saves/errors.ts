/**
 * Why a save couldn't be made on this computer:
 * - not_a_project: no DAW the app knows opens this file
 * - project_unreadable: the project file is gone, or can't be read
 * - too_many_files: more than a version can hold
 * - disk_full: no room left for the local copy
 * - not_linked: the app doesn't know which StemHub project this file belongs to
 * - other_account: another user of this computer linked this file
 * - unchanged: the file is the same as the version it holds
 */
export type SaveErrorKind = "not_a_project" | "project_unreadable" | "too_many_files" | "disk_full" | "not_linked" | "other_account" | "unchanged";

export class SaveError extends Error {
    constructor(
        readonly kind: SaveErrorKind,
        message: string,
        options?: ErrorOptions,
    ) {
        super(message, options);
        this.name = "SaveError";
    }
}

/** A file the computer can't read: one sample like this doesn't stop a save. */
export class FileUnreadable extends Error {
    constructor(file: string, options: ErrorOptions) {
        super(`Couldn't read ${file}.`, options);
        this.name = "FileUnreadable";
    }
}

/** The server refused the version because of its branch: someone saved there since, or
 * the branch or the version the save comes from is gone. It can go on another branch. */
export class BranchRefused extends Error {
    constructor(cause: Error) {
        super(cause.message, { cause });
        this.name = "BranchRefused";
    }
}
