/**
 * Why a save couldn't be made on this computer:
 * - not_a_project: no DAW the app knows opens this file
 * - project_unreadable: the project file is gone, or can't be read
 * - too_many_files: more than a version can hold
 * - disk_full: no room left for the local copy
 */
export type SaveErrorKind = "not_a_project" | "project_unreadable" | "too_many_files" | "disk_full";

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

/** The system's code for a failed file operation, such as "ENOENT". */
export const codeOf = (error: unknown): string | null =>
    error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : null;
