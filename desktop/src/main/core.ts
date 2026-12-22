// The app core's versions: what the pages will use to save and restore. It goes
// on with no window open. index.ts plugs it into Electron.
import { join } from "node:path";
import { createApiClient, type ApiClient } from "./api/client";
import { signedOutError } from "./api/errors";
import { restoreVersion, type Restored, type RestoreOptions, type RestoreRequest } from "./restores";
import { SaveQueue, SaveStore, type QueueOptions, type SignedIn } from "./saves";
import type { Session } from "./session";
import { WorkingCopies } from "./workingCopies";

export interface CoreOptions {
    session: Pick<Session, "token" | "refused" | "onChange">;
    apiUrl: string;
    appVersion: string;
    /** Where the app keeps its own files. */
    appData: string;
    documents: string;
    /** Folders that hold more than one project: their other files are never taken into a version. */
    sharedFolders: readonly string[];
    onChange?: QueueOptions["onChange"];
    onSent?: QueueOptions["onSent"];
}

export interface Core {
    api: ApiClient;
    queue: SaveQueue;
    workingCopies: WorkingCopies;
    /** Restores a version, and records what its project file holds: a save of it builds on this version. */
    restore(request: RestoreRequest, options?: Pick<RestoreOptions, "signal" | "onProgress">): Promise<Restored>;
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
    session.onChange(() => queue.wake());

    return {
        api,
        queue,
        workingCopies,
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

/** Who is signed in, asked once per sign-in. */
function signedInUsers(session: CoreOptions["session"], apiWith: (token: () => string | null) => ApiClient): Pick<QueueOptions, "signedIn" | "knownAccount"> {
    let known: (SignedIn & { token: string }) | null = null;
    const signedIn = async (): Promise<SignedIn> => {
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
