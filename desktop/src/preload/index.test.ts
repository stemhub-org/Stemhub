// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { SESSION_CHANNELS, type StemhubBridge } from "../shared/bridge";

const electron = vi.hoisted(() => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: { sendSync: vi.fn(), send: vi.fn(), on: vi.fn() },
}));
vi.mock("electron", () => electron);

let session: StemhubBridge["session"];
beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    electron.ipcRenderer.sendSync.mockReturnValue("tok");
    await import("./index");
    const [name, bridge] = electron.contextBridge.exposeInMainWorld.mock.calls[0] as [string, StemhubBridge];
    expect(name).toBe("stemhub");
    session = bridge.session;
});

it("knows the session before the page runs", () => {
    expect(electron.ipcRenderer.sendSync).toHaveBeenCalledExactlyOnceWith(SESSION_CHANNELS.read);
    expect(session.token()).toBe("tok");
});

it("tells the app core about a sign-in or a sign-out, and uses it at once", () => {
    session.save("new", true);
    expect(session.token()).toBe("new");
    expect(electron.ipcRenderer.send).toHaveBeenLastCalledWith(SESSION_CHANNELS.save, "new", true);
    session.clear();
    expect(session.token()).toBeNull();
    expect(electron.ipcRenderer.send).toHaveBeenLastCalledWith(SESSION_CHANNELS.clear);
});

it("follows the changes made elsewhere in the app", () => {
    const [channel, listener] = electron.ipcRenderer.on.mock.calls[0] as [string, (event: unknown, token: string | null) => void];
    expect(channel).toBe(SESSION_CHANNELS.changed);
    listener({}, null);
    expect(session.token()).toBeNull();
});
