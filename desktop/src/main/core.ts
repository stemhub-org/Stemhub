// The app core's versions: what the pages will use to save and restore. It goes
// on with no window open. index.ts plugs it into Electron.
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createApiClient, type ApiClient } from "./api/client";
import { ApiError, signedOutError } from "./api/errors";
import { isInUse } from "./files/disk";
import { importPluginRecord, type ImportOptions } from "./pluginRecord";
import { restoreVersion, type Restored, type RestoreOptions, type RestoreRequest } from "./restores";
import { SaveQueue, SaveStore, type QueueOptions } from "./saves";
import type { Session } from "./session";
import { WorkingCopies } from "./workingCopies";

const IMPORT_RETRY_MS = 60_000;

export interface CoreOptions {
    session: Pick<Session, "token" | "refused" | "onChange">;
    apiUrl: string;
    appVersion: string;
    /** Where the app keeps its own files. */
    appData: string;
    documents: string;
    /** The plugin's record of the project files (`pluginRecordFile`). */
    pluginRecord: string;
    /** Folders that hold more than one project: their other files are never taken into a version. */
    sharedFolders: readonly string[];
    /** How long to wait before trying the import of the plugin's record again. */
    importRetryMs?: number;
    onChange?: QueueOptions["onChange"];
    onSent?: QueueOptions["onSent"];
}

export interface Core {
    api: ApiClient;
    queue: SaveQueue;
    workingCopies: WorkingCopies;
    /** Restores a version, and records what its project file holds: a save of it builds on this version. */
    restore(request: RestoreRequest, options?: Pick<RestoreOptions, "signal" | "onProgress">): Promise<Restored>;
    /** Before the app quits: ends once the saves being copied are safe. */
    close(): Promise<void>;
}

export async function openCore(options: CoreOptions): Promise<Core> {
    const { session, documents, sharedFolders, onChange, onSent } = options;
    const apiWith = (token: () => string | null) =>
        createApiClient({ baseUrl: options.apiUrl, appVersion: options.appVersion, token, onSignedOut: (refused) => session.refused(refused) });
    const api = apiWith(() => session.token);
    const users = signedInUsers(session, apiWith);
    const workingCopies = await WorkingCopies.open(join(options.appData, "working-copies.json"));
    const store = new SaveStore(join(options.appData, "saves"));
    const queue = await SaveQueue.open({ store, workingCopies, ...users, documents, sharedFolders, onChange, onSent });
    const plugin = importer({ record: options.pluginRecord, workingCopies, signedIn: users.signedIn }, options.importRetryMs ?? IMPORT_RETRY_MS);
    plugin.start();
    session.onChange(() => {
        queue.wake();
        plugin.start();
    });

    return {
        api,
        queue,
        workingCopies,
        close() {
            plugin.stop();
            return queue.close();
        },
        async restore(request, { signal, onProgress } = {}) {
            const { account } = await users.signedIn();
            const { branch_id } = await api.getVersion(request.versionId);
            const restored = await restoreVersion(request, { api, documents, signal, onProgress });
            await workingCopies.set({
                file: restored.projectFile,
                account,
                project_id: request.projectId,
                branch_id,
                version_id: request.versionId,
                sha256: restored.projectSha256,
                approved_outside: [],
            });
            return restored;
        },
    };
}

/** Imports the plugin's record for the user signed in, trying again while the server can't be reached. */
function importer(options: ImportOptions, retryMs: number): { start(): void; stop(): void } {
    let running = new AbortController();
    const run = async (signal: AbortSignal) => {
        while (!signal.aborted) {
            try {
                return await importPluginRecord(options);
            } catch (error) {
                // The next sign-in starts it again.
                if (error instanceof ApiError && error.kind === "signed_out") return;
                const canRetry = error instanceof ApiError && error.retryable;
                if (!canRetry) console.error("Couldn't import the plugin's working copies:", error);
                // On Windows, the plugin may be writing its record right now.
                if (!canRetry && !isInUse(error)) return;
            }
            await sleep(retryMs, undefined, { signal, ref: false }).catch(() => undefined);
        }
    };
    const stop = () => running.abort();
    return {
        stop,
        start() {
            stop();
            running = new AbortController();
            void run(running.signal);
        },
    };
}

interface SignedInUser {
    token: string;
    account: string;
    api: ApiClient;
}

/** Who is signed in, asked once per sign-in. */
function signedInUsers(session: CoreOptions["session"], apiWith: (token: () => string | null) => ApiClient): { signedIn(): Promise<SignedInUser>; knownAccount(): string | null } {
    let known: SignedInUser | null = null;
    const signedIn = async (): Promise<SignedInUser> => {
        const { token } = session;
        if (token === null) throw signedOutError();
        if (known?.token === token) return known;
        // Never goes on with the next user's session.
        const api = apiWith(() => (session.token === token ? token : null));
        const { id: account } = await api.me();
        // Someone else signed in meanwhile.
        if (session.token !== token) return signedIn();
        known = { token, account, api };
        return known;
    };
    return { signedIn, knownAccount: () => (known !== null && known.token === session.token ? known.account : null) };
}
