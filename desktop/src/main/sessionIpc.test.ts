// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { SESSION_CHANNELS } from "../shared/bridge";
import { serveSession, type IpcEvent } from "./sessionIpc";

const APP = "app://stemhub";

function setUp() {
    const listeners = new Map<string, (event: IpcEvent, ...args: unknown[]) => void>();
    const session = { token: "tok" as string | null, save: vi.fn(), clear: vi.fn(), onChange: vi.fn() };
    const send = vi.fn();
    serveSession({ ipc: { on: (channel, listener) => listeners.set(channel, listener) }, session, appOrigin: APP, broadcast: send });
    const emit = (channel: string, url: string | null, ...args: unknown[]) => {
        const event: IpcEvent = { senderFrame: url === null ? null : { url }, returnValue: undefined };
        listeners.get(channel)!(event, ...args);
        return event.returnValue;
    };
    return { emit, session, send };
}

describe("serveSession", () => {
    it("gives the app's pages the session and lets them change it", () => {
        const { emit, session } = setUp();
        expect(emit(SESSION_CHANNELS.read, `${APP}/dashboard`)).toBe("tok");
        emit(SESSION_CHANNELS.save, `${APP}/login`, "new", true);
        expect(session.save).toHaveBeenCalledWith("new", { remember: true });
        emit(SESSION_CHANNELS.clear, `${APP}/dashboard`);
        expect(session.clear).toHaveBeenCalledOnce();
    });

    it("gives nothing to any other page", () => {
        const { emit, session } = setUp();
        for (const url of ["https://evil.example/", `${APP}.evil.example/`, null]) {
            expect(emit(SESSION_CHANNELS.read, url)).toBeNull();
            emit(SESSION_CHANNELS.save, url, "theirs", true);
            emit(SESSION_CHANNELS.clear, url);
        }
        expect(session.save).not.toHaveBeenCalled();
        expect(session.clear).not.toHaveBeenCalled();
    });

    it("ignores what can't be a token", () => {
        const { emit, session } = setUp();
        for (const token of ["", 3, null, { a: 1 }, "x".repeat(10_000), "a\r\nX-Header: b"]) emit(SESSION_CHANNELS.save, `${APP}/login`, token, true);
        expect(session.save).not.toHaveBeenCalled();
    });

    it("tells every window about a change", () => {
        const { session, send } = setUp();
        session.onChange.mock.calls[0][0](null);
        expect(send).toHaveBeenCalledWith(SESSION_CHANNELS.changed, null);
    });
});
