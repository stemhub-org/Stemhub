import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, net, protocol, shell } from "electron";
import { APP_ORIGIN, APP_SCHEME, browserUrl, CONTENT_SECURITY_POLICY, rendererFile } from "./routes";

const SITE_URL = process.env.STEMHUB_SITE_URL ?? "https://stemhub.fr";
// set by electron-vite while developing: the renderer comes from its dev server
const DEV_RENDERER_URL = process.env.ELECTRON_RENDERER_URL;
const RENDERER_DIR = join(__dirname, "../renderer");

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
        webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    window.once("ready-to-show", () => window.show());

    const appOrigin = DEV_RENDERER_URL ? new URL(DEV_RENDERER_URL).origin : APP_ORIGIN;
    const openInBrowser = (url: string) => {
        const target = browserUrl(url, appOrigin, SITE_URL);
        if (target) void shell.openExternal(target);
    };

    // new windows (target="_blank", window.open) open in the browser
    window.webContents.setWindowOpenHandler(({ url }) => {
        openInBrowser(url);
        return { action: "deny" };
    });
    // so does leaving the app; reloads inside it (e.g. to /login) stay
    window.webContents.on("will-navigate", (event, url) => {
        if (url === appOrigin || url.startsWith(`${appOrigin}/`)) return;
        event.preventDefault();
        openInBrowser(url);
    });

    void window.loadURL(DEV_RENDERER_URL ? new URL("/dashboard", DEV_RENDERER_URL).toString() : `${APP_ORIGIN}/dashboard`);
}

app.whenReady().then(() => {
    protocol.handle(APP_SCHEME, async (request) => {
        const file = rendererFile(request.url, RENDERER_DIR);
        const response = await net.fetch(pathToFileURL(file).toString());
        if (!file.endsWith(".html")) return response;
        const headers = new Headers(response.headers);
        headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
        return new Response(response.body, { status: response.status, headers });
    });
    createWindow();

    // macOS: clicking the Dock icon with no window open opens one
    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
