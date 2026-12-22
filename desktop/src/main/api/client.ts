// The StemHub API, one typed function per call the app core makes.
// It never retries: the save queue decides that, from ApiError.retryable.
//
// Node's fetch, not Electron's net.fetch: that one would send the access token
// on to the storage provider a download is redirected to.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { answerError, ApiError, foreignAnswerError, networkError, parseJson, signedOutError } from "./errors";
import { fileForm } from "./fileBody";
import { branchSchema, missingFilesSchema, projectSchema, userSchema, versionSchema, type Branch, type NewVersion, type Project, type User, type Version } from "./schemas";

const APP_VERSION_HEADER = "X-StemHub-App-Version";
const ANSWER_TIMEOUT_MS = 30_000;
/** What the API accepts in one check-missing request. */
const CHECK_MISSING_MAX = 1000;

export interface ApiClientOptions {
    baseUrl: string;
    appVersion: string;
    token: () => string | null;
    /** The server refused this token. */
    onSignedOut: (token: string) => void;
    timeoutMs?: number;
}

interface Call {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    json?: unknown;
    /** The file to send. */
    file?: { path: string; sha256: string };
    signal?: AbortSignal;
    /** File transfers take as long as they need. */
    transfer?: boolean;
}

export interface ApiClient {
    me(): Promise<User>;
    listProjects(): Promise<Project[]>;
    createProject(name: string): Promise<Project>;
    listBranches(projectId: string): Promise<Branch[]>;
    createBranch(projectId: string, name: string, startVersionId: string | null): Promise<Branch>;
    /** Newest first. `before` is the last version of the previous page. */
    listVersions(branchId: string, page: { limit: number; before?: string }): Promise<Version[]>;
    getVersion(versionId: string): Promise<Version>;
    createVersion(branchId: string, version: NewVersion): Promise<Version>;
    updateMessage(versionId: string, message: string | null): Promise<Version>;
    /** Which of these files the server doesn't have. */
    checkMissing(projectId: string, sha256s: readonly string[], signal?: AbortSignal): Promise<string[]>;
    uploadFile(projectId: string, sha256: string, path: string, signal?: AbortSignal): Promise<void>;
    /** The file's bytes as they arrive, to be checked against `sha256` by the caller. */
    downloadFile(projectId: string, sha256: string, signal?: AbortSignal): Promise<AsyncIterable<Uint8Array>>;
}

/** What a request sends; fetch reads a generator as it goes. */
function bodyOf({ json, file }: Call): { type?: string; body?: BodyInit } {
    if (json !== undefined) return { type: "application/json", body: JSON.stringify(json) };
    if (!file) return {};
    const boundary = `stemhub-${randomUUID()}`;
    return { type: `multipart/form-data; boundary=${boundary}`, body: fileForm(file.path, file.sha256, boundary) as unknown as BodyInit };
}

/** The app's own error, thrown while fetch was reading the file it sends. */
function errorBehind(error: unknown): ApiError | null {
    if (error instanceof ApiError) return error;
    return error instanceof Error ? errorBehind(error.cause) : null;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
    const { appVersion, onSignedOut, timeoutMs = ANSWER_TIMEOUT_MS } = options;
    const baseUrl = options.baseUrl.replace(/\/+$/, "");

    /** Runs one step of a request; what fails is the network, unless the caller cancelled or the file sent changed. */
    async function reach<T>(step: Promise<T>, cancelled?: AbortSignal): Promise<T> {
        try {
            return await step;
        } catch (cause) {
            cancelled?.throwIfAborted();
            throw errorBehind(cause) ?? networkError(cause);
        }
    }

    async function send(path: string, call: Call): Promise<Response> {
        const token = options.token();
        if (token === null) throw signedOutError();
        const headers = new Headers({ Authorization: `Bearer ${token}`, [APP_VERSION_HEADER]: appVersion });
        const { type, body } = bodyOf(call);
        if (type) headers.set("Content-Type", type);
        const signals = [...(call.signal ? [call.signal] : []), ...(call.transfer ? [] : [AbortSignal.timeout(timeoutMs)])];
        const request = fetch(baseUrl + path, {
            method: call.method ?? "GET",
            headers,
            body,
            signal: AbortSignal.any(signals),
            // Required to send a file as it is read.
            duplex: "half",
        } as RequestInit);
        const response = await reach(request, call.signal);
        if (response.ok) return response;

        const refusal = await reach(response.text(), call.signal);
        if (response.redirected) {
            // The answer of the storage provider, whose refusals say nothing about the session.
            throw new ApiError("server", "The file storage had a problem.", { status: response.status, retryable: true });
        }
        const error = answerError(response.status, refusal);
        if (error.kind === "signed_out") onSignedOut(token);
        throw error;
    }

    async function read<T>(schema: z.ZodType<T>, path: string, call: Call = {}): Promise<T> {
        const response = await send(path, call);
        const answer = parseJson(await reach(response.text(), call.signal));
        if (answer === undefined) throw foreignAnswerError(response.status);
        const parsed = schema.safeParse(answer);
        if (parsed.success) return parsed.data;
        throw new ApiError("unexpected_answer", "The StemHub server gave an unexpected answer.", { status: response.status, cause: parsed.error });
    }

    /** The bytes of an answer; being cut or cancelled on the way is reported like for any request. */
    async function* bytes(response: Response, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
        if (response.body === null) return;
        const reader = response.body.getReader();
        try {
            for (;;) {
                const { done, value } = await reach(reader.read(), signal);
                if (done) return;
                yield value;
            }
        } finally {
            // Nothing left to do if it already failed.
            await reader.cancel().catch(() => undefined);
        }
    }

    return {
        me: () => read(userSchema, "/auth/me"),
        listProjects: () => read(z.array(projectSchema), "/projects/"),
        createProject: (name) => read(projectSchema, "/projects/", { method: "POST", json: { name } }),
        listBranches: (projectId) => read(z.array(branchSchema), `/projects/${projectId}/branches/`),
        createBranch: (projectId, name, startVersionId) =>
            read(branchSchema, `/projects/${projectId}/branches/`, { method: "POST", json: { name, start_version_id: startVersionId } }),
        listVersions: (branchId, { limit, before }) => {
            const query = new URLSearchParams({ limit: String(limit), ...(before ? { before } : {}) });
            return read(z.array(versionSchema), `/branches/${branchId}/versions/?${query}`);
        },
        getVersion: (versionId) => read(versionSchema, `/versions/${versionId}`),
        createVersion: (branchId, version) => read(versionSchema, `/branches/${branchId}/versions/from-manifest`, { method: "POST", json: version }),
        updateMessage: (versionId, message) => read(versionSchema, `/versions/${versionId}`, { method: "PATCH", json: { message } }),

        async checkMissing(projectId, sha256s, signal) {
            let missing: string[] = [];
            for (let start = 0; start < sha256s.length; start += CHECK_MISSING_MAX) {
                const json = { sha256s: sha256s.slice(start, start + CHECK_MISSING_MAX) };
                const answer = await read(missingFilesSchema, `/projects/${projectId}/blobs/check-missing`, { method: "POST", json, signal });
                missing = [...missing, ...answer.missing];
            }
            return missing;
        },

        async uploadFile(projectId, sha256, path, signal) {
            const response = await send(`/projects/${projectId}/blobs/${sha256}`, { method: "PUT", file: { path, sha256 }, signal, transfer: true });
            await reach(response.arrayBuffer(), signal);
        },

        async downloadFile(projectId, sha256, signal) {
            const response = await send(`/projects/${projectId}/blobs/${sha256}`, { signal, transfer: true });
            return bytes(response, signal);
        },
    };
}
