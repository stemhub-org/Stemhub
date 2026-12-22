import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, net, powerMonitor, protocol, safeStorage, shell } from "electron";
import { trustSystemCertificates } from "./certificates";
import { API_URL, SITE_URL } from "./config";
import { openCore, type Core } from "./core";
import { pluginRecordFile } from "./pluginRecord";
import { APP_ORIGIN, APP_SCHEME, browserUrl, CONTENT_SECURITY_POLICY, isAppUrl, rendererFile } from "./routes";
import { Session } from "./session";
import { serveSession } from "./sessionIpc";

// Set by electron-vite while developing: the renderer comes from its dev server.
// Never read once installed: that page is given the session.
const DEV_RENDERER_URL = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
const RENDERER_DIR = join(__dirname, "../renderer");
const PAGES_ORIGIN = DEV_RENDERER_URL ? new URL(DEV_RENDERER_URL).origin : APP_ORIGIN;

// Whatever name the app is installed under: on macOS, "StemHub" would be the plugin's own folder,
// which has a working-copies.json too.
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", join(app.getPath("appData"), "stemhub-desktop"));

// Before the app is ready: app:// behaves like https (storage, fetch, CORS).
protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function createWindow(): void {
    const window = new BrowserWindow({
        width: 1280,
        height: 820,
        minWidth: 960,
        minHeight: 640,
        title: "StemHub",
        backgroundColor: "#0A0A0A",
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
            preload: join(__dirname, "../preload/index.js"),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
        },
    });
    window.once("ready-to-show", () => window.show());

    const openInBrowser = (url: string) => {
        const target = browserUrl(url, PAGES_ORIGIN, SITE_URL);
        if (target) void shell.openExternal(target);
    };

    // new windows (target="_blank", window.open) open in the browser
    window.webContents.setWindowOpenHandler(({ url }) => {
        openInBrowser(url);
        return { action: "deny" };
    });
    // so does leaving the app; reloads inside it (e.g. to /login) stay
    window.webContents.on("will-navigate", (event, url) => {
        if (isAppUrl(url, PAGES_ORIGIN)) return;
        event.preventDefault();
        openInBrowser(url);
    });

    void window.loadURL(`${PAGES_ORIGIN}/dashboard`);
}

/** The session kept by the app core, open to the app's own pages. */
function openSession(): Session {
    const session = new Session({
        file: join(app.getPath("userData"), "session"),
        cipher: {
            isAvailable: () => safeStorage.isEncryptionAvailable(),
            encrypt: (text) => safeStorage.encryptString(text),
            decrypt: (data) => safeStorage.decryptString(data),
        },
    });
    serveSession({
        ipc: ipcMain,
        session,
        appOrigin: PAGES_ORIGIN,
        broadcast: (channel, ...args) => BrowserWindow.getAllWindows().forEach((window) => window.webContents.send(channel, ...args)),
    });
    return session;
}

/** Saves left by the last run start going out at once. */
function startCore(session: Session): void {
    const opening = openCore({
        session,
        apiUrl: API_URL,
        appVersion: app.getVersion(),
        appData: app.getPath("userData"),
        documents: app.getPath("documents"),
        pluginRecord: pluginRecordFile(process.platform, app.getPath("appData"), process.env),
        sharedFolders: [app.getPath("desktop"), app.getPath("downloads"), app.getPath("music")],
    });
    opening.then(({ queue }) => powerMonitor.on("resume", () => queue.wake())).catch((error: unknown) => console.error("Couldn't open the saves:", error));
    closeBeforeQuitting(opening);
}

/** A save being copied is finished first. */
function closeBeforeQuitting(opening: Promise<Core>): void {
    let isClosed = false;
    app.on("will-quit", (event) => {
        if (isClosed) return;
        event.preventDefault();
        void opening
            .then((core) => core.close())
            .catch((error: unknown) => console.error("Couldn't close the saves:", error))
            .finally(() => {
                isClosed = true;
                // Not at once: Electron ignores it while it still handles this event.
                setImmediate(() => app.quit());
            });
    });
}

/** Opening the app again shows the window it already has. */
function showWindow(): void {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) return createWindow();
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
}

function start(): void {
    trustSystemCertificates();
    protocol.handle(APP_SCHEME, async (request) => {
        const file = rendererFile(request.url, RENDERER_DIR);
        const response = await net.fetch(pathToFileURL(file).toString());
        if (!file.endsWith(".html")) return response;
        const headers = new Headers(response.headers);
        headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
        return new Response(response.body, { status: response.status, headers });
    });
    startCore(openSession());
    createWindow();

    // macOS: clicking the Dock icon with no window open opens one
    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
    app.on("second-instance", showWindow);
}

// One app at a time: two would each have their own idea of the session.
if (app.requestSingleInstanceLock()) void app.whenReady().then(start);
else app.quit();

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
