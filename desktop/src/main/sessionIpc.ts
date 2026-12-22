// Lets the app's pages, and no other page, read and change the session.
import { SESSION_CHANNELS } from "../shared/bridge";
import { isAppUrl } from "./routes";
import type { Session } from "./session";

export interface IpcEvent {
    senderFrame: { url: string } | null;
    returnValue: unknown;
}

interface Options {
    ipc: { on(channel: string, listener: (event: IpcEvent, ...args: unknown[]) => void): unknown };
    session: Pick<Session, "token" | "save" | "clear" | "onChange">;
    appOrigin: string;
    /** Sends to every window of the app. */
    broadcast(channel: string, ...args: unknown[]): void;
}

const MAX_TOKEN_LENGTH = 8192;

/** Printable and without spaces: it goes into a request header. */
const isToken = (value: unknown): value is string =>
    typeof value === "string" && value.length <= MAX_TOKEN_LENGTH && /^[\x21-\x7e]+$/.test(value);

export function serveSession({ ipc, session, appOrigin, broadcast }: Options): void {
    const fromApp = (event: IpcEvent) => event.senderFrame !== null && isAppUrl(event.senderFrame.url, appOrigin);

    ipc.on(SESSION_CHANNELS.read, (event) => {
        event.returnValue = fromApp(event) ? session.token : null;
    });
    ipc.on(SESSION_CHANNELS.save, (event, token, remember) => {
        if (fromApp(event) && isToken(token)) session.save(token, { remember: remember === true });
    });
    ipc.on(SESSION_CHANNELS.clear, (event) => {
        if (fromApp(event)) session.clear();
    });
    session.onChange((token) => broadcast(SESSION_CHANNELS.changed, token));
}
