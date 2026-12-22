// The only door between the app's pages and the app core.
import { contextBridge, ipcRenderer } from "electron";
import { SESSION_CHANNELS, type StemhubBridge } from "../shared/bridge";

// Read once, before the page runs: the web app's code needs the token at once.
let token = ipcRenderer.sendSync(SESSION_CHANNELS.read) as string | null;
ipcRenderer.on(SESSION_CHANNELS.changed, (_event, next: string | null) => {
    token = next;
});

const bridge: StemhubBridge = {
    session: {
        token: () => token,
        save: (next, remember) => {
            token = next;
            ipcRenderer.send(SESSION_CHANNELS.save, next, remember);
        },
        clear: () => {
            token = null;
            ipcRenderer.send(SESSION_CHANNELS.clear);
        },
    },
};

contextBridge.exposeInMainWorld("stemhub", bridge);
