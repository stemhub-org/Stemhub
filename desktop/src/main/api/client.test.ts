// @vitest-environment node
import { createHash, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApiClient, type ApiClient, type ApiClientOptions } from "./client";
import { ApiError } from "./errors";

type Handler = (request: IncomingMessage, response: ServerResponse, body: Buffer) => void;

const servers: Server[] = [];

async function serve(handler: Handler): Promise<string> {
    const server = createServer((request, response) => {
        const chunks: Buffer[] = [];
        request.on("data", (chunk: Buffer) => chunks.push(chunk));
        request.on("end", () => handler(request, response, Buffer.concat(chunks)));
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const json = (response: ServerResponse, status: number, body: unknown) =>
    response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));

const onSignedOut = vi.fn();

function clientFor(baseUrl: string, options: Partial<ApiClientOptions> = {}): ApiClient {
    return createApiClient({ baseUrl, appVersion: "1.2.3", token: () => "tok", onSignedOut, ...options });
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
    const error = await promise.then(() => null, (reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
}

async function readAll(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

const PROJECT = randomUUID();
const BRANCH = randomUUID();
const VERSION = {
    id: randomUUID(),
    branch_id: BRANCH,
    created_by: null,
    message: null,
    parent_version_id: null,
    merged_version_id: null,
    source_daw: "FL Studio",
    source_project_filename: "Night Drive.flp",
    manifest_json: null,
    created_at: "2026-12-22T10:00:00Z",
};

beforeEach(() => onSignedOut.mockReset());
afterEach(() => {
    for (const server of servers.splice(0)) {
        server.closeAllConnections();
        server.close();
    }
});

describe("every request", () => {
    it("carries the token and the app's version, and returns the fields the app uses", async () => {
        const seen: IncomingMessage[] = [];
        const url = await serve((request, response) => {
            seen.push(request);
            json(response, 200, [{ id: PROJECT, name: "Night Drive", owner_id: randomUUID(), added_later: 1 }]);
        });
        const projects = await clientFor(url).listProjects();
        expect(projects).toEqual([expect.objectContaining({ id: PROJECT, name: "Night Drive" })]);
        expect(seen[0].url).toBe("/projects/");
        expect(seen[0].headers.authorization).toBe("Bearer tok");
        expect(seen[0].headers["x-stemhub-app-version"]).toBe("1.2.3");
    });

    it("isn't sent while signed out", async () => {
        const handler = vi.fn();
        const error = await failure(clientFor(await serve(handler), { token: () => null }).listProjects());
        expect(error.kind).toBe("signed_out");
        expect(handler).not.toHaveBeenCalled();
        expect(onSignedOut).not.toHaveBeenCalled();
    });

    it("says which token the server refused", async () => {
        const url = await serve((_, response) => json(response, 401, { detail: "Could not validate credentials" }));
        const error = await failure(clientFor(url).me());
        expect(error).toMatchObject({ kind: "signed_out", status: 401, retryable: false });
        expect(onSignedOut).toHaveBeenCalledExactlyOnceWith("tok");
    });

    it("refuses an answer that isn't what the app expects", async () => {
        const url = await serve((_, response) => json(response, 200, [{ id: "../../etc", name: 3 }]));
        expect(await failure(clientFor(url).listProjects())).toMatchObject({ kind: "unexpected_answer", retryable: false });
    });

    it.each([200, 401, 403, 404])("waits when something else than the API answers with %i", async (status) => {
        const url = await serve((_, response) => response.writeHead(status).end("<html>Sign in to the hotel Wi-Fi</html>"));
        expect(await failure(clientFor(url).listProjects())).toMatchObject({ kind: "unexpected_answer", status, retryable: true });
        expect(onSignedOut).not.toHaveBeenCalled();
    });

    it("goes to the API's address, whatever its path", async () => {
        const urls: (string | undefined)[] = [];
        const url = await serve((request, response) => {
            urls.push(request.url);
            json(response, 200, []);
        });
        await clientFor(`${url}/api`).listProjects();
        await clientFor(`${url}/api/`).listProjects();
        expect(urls).toEqual(["/api/projects/", "/api/projects/"]);
    });
});

describe("failures", () => {
    it.each([
        [500, true], [503, true], [429, true], [408, true], [400, false], [403, false], [404, false], [422, false],
    ])("%i: worth sending again? %s", async (status, retryable) => {
        const url = await serve((_, response) => json(response, status, { detail: "Reason." }));
        expect(await failure(clientFor(url).me())).toMatchObject({ status, retryable, message: "Reason." });
        expect(onSignedOut).not.toHaveBeenCalled();
    });

    it("are worth sending again when the server can't be reached or doesn't answer", async () => {
        expect(await failure(clientFor("http://127.0.0.1:1").me())).toMatchObject({ kind: "network", status: 0, retryable: true });
        const silent = await serve(() => undefined);
        expect(await failure(clientFor(silent, { timeoutMs: 50 }).me())).toMatchObject({ kind: "network", retryable: true });
        const cut = await serve((_, response) => {
            response.writeHead(200, { "Content-Length": "100" }).write("[");
            setTimeout(() => response.destroy(), 20);
        });
        expect(await failure(clientFor(cut).listProjects())).toMatchObject({ kind: "network", retryable: true });
    });

    it("aren't reported as such when the app itself cancels", async () => {
        const controller = new AbortController();
        const silent = await serve(() => controller.abort());
        await expect(clientFor(silent).checkMissing(PROJECT, ["a".repeat(64)], controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    });

    it("name the oldest app version the server accepts", async () => {
        const url = await serve((_, response) => json(response, 426, { detail: { error: "app_update_required", minimum_version: "2.0.0" } }));
        expect(await failure(clientFor(url).me())).toMatchObject({ kind: "app_update_required", minimumVersion: "2.0.0", retryable: false });
    });
});

describe("creating a version", () => {
    const save = { version_id: VERSION.id, expected_head_version_id: null, parent_version_id: null, message: "Kick", manifest: { manifest_version: 3 } };

    it("sends the id the app chose and the version it started from", async () => {
        let sent: unknown;
        const url = await serve((request, response, body) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe(`/branches/${BRANCH}/versions/from-manifest`);
            sent = JSON.parse(body.toString());
            json(response, 201, VERSION);
        });
        expect((await clientFor(url).createVersion(BRANCH, save)).id).toBe(VERSION.id);
        expect(sent).toEqual(save);
    });

    it("tells a save on an outdated version from missing files and from other conflicts", async () => {
        const head = randomUUID();
        const answers: unknown[] = [
            { error: "outdated_save", head_version_id: head },
            { error: "missing_blobs", missing: ["a".repeat(64)] },
            "Something else",
        ];
        const url = await serve((_, response) => json(response, 409, { detail: answers.shift() }));
        const client = clientFor(url);
        expect(await failure(client.createVersion(BRANCH, save))).toMatchObject({ kind: "outdated_save", headVersionId: head });
        expect(await failure(client.createVersion(BRANCH, save))).toMatchObject({ kind: "missing_files", missing: ["a".repeat(64)] });
        expect(await failure(client.createVersion(BRANCH, save))).toMatchObject({ kind: "refused", message: "Something else" });
    });
});

describe("history", () => {
    it("is read page by page", async () => {
        const urls: (string | undefined)[] = [];
        const url = await serve((request, response) => {
            urls.push(request.url);
            json(response, 200, [VERSION]);
        });
        await clientFor(url).listVersions(BRANCH, { limit: 50 });
        await clientFor(url).listVersions(BRANCH, { limit: 50, before: VERSION.id });
        expect(urls).toEqual([
            `/branches/${BRANCH}/versions/?limit=50`,
            `/branches/${BRANCH}/versions/?limit=50&before=${VERSION.id}`,
        ]);
    });
});

describe("files", () => {
    const content = Buffer.from("RIFF kick");
    const sha256 = createHash("sha256").update(content).digest("hex");

    it("asks which are missing, a thousand at a time", async () => {
        const sizes: number[] = [];
        const url = await serve((_, response, body) => {
            const { sha256s } = JSON.parse(body.toString()) as { sha256s: string[] };
            sizes.push(sha256s.length);
            json(response, 200, { missing: [sha256s[0]] });
        });
        const all = Array.from({ length: 1001 }, (_, index) => index.toString(16).padStart(64, "0"));
        expect(await clientFor(url).checkMissing(PROJECT, all)).toEqual([all[0], all[1000]]);
        expect(await clientFor(url).checkMissing(PROJECT, [])).toEqual([]);
        expect(sizes).toEqual([1000, 1]);
    });

    it("uploads one from the disk", async () => {
        const folder = await mkdtemp(join(tmpdir(), "stemhub-api-"));
        try {
            await writeFile(join(folder, "kick.wav"), content);
            let received = "";
            const url = await serve((request, response, body) => {
                expect(request.method).toBe("PUT");
                expect(request.url).toBe(`/projects/${PROJECT}/blobs/${sha256}`);
                expect(request.headers["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
                received = body.toString();
                json(response, 200, { sha256, size_bytes: content.length });
            });
            await clientFor(url).uploadFile(PROJECT, sha256, join(folder, "kick.wav"));
            expect(received).toContain('name="file"');
            expect(received).toContain("RIFF kick");
            // the name on the user's disk is nobody else's business
            expect(received).not.toContain("kick.wav");
        } finally {
            await rm(folder, { recursive: true });
        }
    });

    it("doesn't blame the network for a file that changed or is gone", async () => {
        const folder = await mkdtemp(join(tmpdir(), "stemhub-api-"));
        try {
            const path = join(folder, "kick.wav");
            await writeFile(path, content);
            const stored = vi.fn((_: IncomingMessage, response: ServerResponse) => json(response, 200, {}));
            const url = await serve(stored);
            // rewritten by the DAW once the upload has started
            const token = () => {
                writeFileSync(path, "another take, longer");
                return "tok";
            };
            expect(await failure(clientFor(url, { token }).uploadFile(PROJECT, sha256, path))).toMatchObject({ kind: "file_unreadable", retryable: false });
            expect(await failure(clientFor(url).uploadFile(PROJECT, sha256, join(folder, "gone.wav")))).toMatchObject({ kind: "file_unreadable" });
            // the server never got a whole request
            expect(stored).not.toHaveBeenCalled();
        } finally {
            await rm(folder, { recursive: true });
        }
    });

    it("stops sending when the app cancels", async () => {
        const folder = await mkdtemp(join(tmpdir(), "stemhub-api-"));
        try {
            const big = Buffer.alloc(30_000_000);
            await writeFile(join(folder, "long.wav"), big);
            const controller = new AbortController();
            const server = createServer((request) => request.once("data", () => controller.abort()));
            servers.push(server);
            await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
            const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
            const upload = clientFor(url).uploadFile(PROJECT, createHash("sha256").update(big).digest("hex"), join(folder, "long.wav"), controller.signal);
            await expect(upload).rejects.toMatchObject({ name: "AbortError" });
        } finally {
            await rm(folder, { recursive: true });
        }
    });

    it("takes the time it needs, unlike any other request", async () => {
        const url = await serve((_, response) => void setTimeout(() => response.end(content), 150));
        const stream = await clientFor(url, { timeoutMs: 30 }).downloadFile(PROJECT, sha256);
        expect((await readAll(stream)).byteLength).toBe(content.length);
    });

    it("says so when a download is cut, or cancelled by the app", async () => {
        const url = await serve((_, response) => {
            response.writeHead(200, { "Content-Length": "100" }).write("RIFF");
            setTimeout(() => response.destroy(), 50);
        });
        const cut = await clientFor(url).downloadFile(PROJECT, sha256);
        expect(await failure(readAll(cut))).toMatchObject({ kind: "network", retryable: true });

        const controller = new AbortController();
        const cancelled = await clientFor(url).downloadFile(PROJECT, sha256, controller.signal);
        controller.abort();
        await expect(readAll(cancelled)).rejects.toMatchObject({ name: "AbortError" });
    });

    it("downloads one, without showing the token to the storage provider", async () => {
        let headers: IncomingMessage["headers"] = {};
        const store = await serve((request, response) => {
            headers = request.headers;
            response.end(content);
        });
        const url = await serve((_, response) => response.writeHead(307, { Location: `${store}/signed` }).end());
        const stream = await clientFor(url).downloadFile(PROJECT, sha256);
        expect(await readAll(stream)).toEqual(content);
        expect(headers.authorization).toBeUndefined();
    });

    it("keeps the user signed in when it's the storage provider that refuses", async () => {
        const store = await serve((_, response) => response.writeHead(401).end("<Error/>"));
        const url = await serve((_, response) => response.writeHead(307, { Location: store }).end());
        expect(await failure(clientFor(url).downloadFile(PROJECT, sha256))).toMatchObject({ kind: "server", retryable: true });
        expect(onSignedOut).not.toHaveBeenCalled();
    });
});
