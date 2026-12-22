import { z } from "zod";

/**
 * What went wrong, as far as the app reacts differently:
 * - network: the server wasn't reached, or the answer was cut short
 * - signed_out: no session, or one the server no longer accepts
 * - outdated_save: someone saved on the branch since (`headVersionId` is the latest version)
 * - missing_files: the version names files the server doesn't have (`missing`)
 * - app_update_required: this app is too old (`minimumVersion`)
 * - server: the server or the storage provider failed
 * - refused: the request itself was refused; the message says why
 * - unexpected_answer: not the StemHub API's answer (a hotel's sign-in page, a proxy)
 * - file_unreadable: the file to upload is gone, or changed since
 */
export type ApiErrorKind =
    | "network"
    | "signed_out"
    | "outdated_save"
    | "missing_files"
    | "app_update_required"
    | "server"
    | "refused"
    | "unexpected_answer"
    | "file_unreadable";

interface Details {
    status?: number;
    retryable?: boolean;
    headVersionId?: string | null;
    missing?: string[];
    minimumVersion?: string;
    cause?: unknown;
}

export class ApiError extends Error {
    /** The HTTP status, or 0 when there was no answer. */
    readonly status: number;
    /** Whether the same request may work later. */
    readonly retryable: boolean;
    readonly headVersionId: string | null;
    readonly missing: readonly string[];
    readonly minimumVersion: string | null;

    constructor(readonly kind: ApiErrorKind, message: string, details: Details = {}) {
        super(message, { cause: details.cause });
        this.name = "ApiError";
        this.status = details.status ?? 0;
        this.retryable = details.retryable ?? false;
        this.headVersionId = details.headVersionId ?? null;
        this.missing = details.missing ?? [];
        this.minimumVersion = details.minimumVersion ?? null;
    }
}

export const networkError = (cause: unknown) =>
    new ApiError("network", "Can't reach the StemHub server.", { retryable: true, cause });

export const signedOutError = (status = 0) => new ApiError("signed_out", "You are signed out. Log in again.", { status });

/** An answer that isn't the API's: the API itself may be reached later. */
export const foreignAnswerError = (status: number, cause?: unknown) =>
    new ApiError("unexpected_answer", "Something other than the StemHub server answered.", { status, retryable: true, cause });

export const fileUnreadableError = (cause: unknown) =>
    new ApiError("file_unreadable", "The file changed or was moved while it was being uploaded.", { cause });

const RETRYABLE_STATUSES = [408, 425, 429];

const detailSchema = z.union([
    z.object({ error: z.literal("outdated_save"), head_version_id: z.string().nullable() }),
    z.object({ error: z.literal("missing_blobs"), missing: z.array(z.string()) }),
    z.object({ error: z.literal("app_update_required"), minimum_version: z.string() }),
    z.string().min(1),
    // FastAPI's validation errors
    z.array(z.object({ msg: z.string() })).nonempty(),
]);

/** The error for an answer that isn't a success. `body` is its text. */
export function answerError(status: number, body: string): ApiError {
    const answer = parseJson(body);
    if (answer === undefined && status < 500) return foreignAnswerError(status);
    if (status === 401) return signedOutError(401);
    const parsed = z.object({ detail: detailSchema }).safeParse(answer);
    const detail = parsed.success ? parsed.data.detail : null;
    if (detail !== null && typeof detail === "object" && "error" in detail) {
        switch (detail.error) {
            case "outdated_save":
                return new ApiError("outdated_save", "Someone saved a newer version on this branch.", { status, headVersionId: detail.head_version_id });
            case "missing_blobs":
                return new ApiError("missing_files", "The server is missing files of this version.", { status, missing: detail.missing });
            case "app_update_required":
                return new ApiError("app_update_required", "This version of StemHub is too old. Update it to go on.", { status, minimumVersion: detail.minimum_version });
        }
    }
    const message = Array.isArray(detail) ? detail.map(({ msg }) => msg).join("; ") : typeof detail === "string" ? detail : null;
    if (status >= 500) return new ApiError("server", message ?? "The StemHub server had a problem.", { status, retryable: true });
    return new ApiError("refused", message ?? `The StemHub server refused the request (${status}).`, {
        status,
        retryable: RETRYABLE_STATUSES.includes(status),
    });
}

/** The JSON value, or undefined when the text isn't JSON. */
export function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}
