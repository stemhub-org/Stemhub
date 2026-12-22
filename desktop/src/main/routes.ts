// Where the app's URLs lead: a file of the built renderer, or the website.
import { extname, join, normalize, sep } from "node:path";

/**
 * The built app is served from app://stemhub, a secure origin of its own:
 * the renderer's routes are real paths (/dashboard, /projects?id=…), so the
 * frontend's own redirects (window.location.href = "/login") work as on the web.
 */
export const APP_SCHEME = "app";
export const APP_ORIGIN = `${APP_SCHEME}://stemhub`;

/**
 * Content Security Policy of the built app: its own code only, and network
 * access to the StemHub API (https, or a local backend while developing).
 * Not used with the dev server, whose React refresh needs an inline script.
 */
export const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https: http://localhost:*",
    "media-src 'self' blob: https: http://localhost:*",
    "connect-src 'self' https: http://localhost:*",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
].join("; ");

/**
 * The file of the built renderer (in `rootDir`) to serve for an app:// URL.
 * A path without an extension is a route of the app: index.html, and React
 * Router shows the page. Paths escaping `rootDir` get index.html too.
 */
export function rendererFile(url: string, rootDir: string): string {
    const { pathname } = new URL(url);
    const index = join(rootDir, "index.html");
    if (!extname(pathname)) return index;
    const file = normalize(join(rootDir, decodeURIComponent(pathname)));
    return file.startsWith(normalize(rootDir) + sep) ? file : index;
}

/** Whether a URL is a page of the app (`appOrigin`: app://stemhub, or the dev server). */
export function isAppUrl(url: string, appOrigin: string): boolean {
    // compared as text: URLs of non-web schemes (app:, file:, mailto:) all have the origin "null"
    return url === appOrigin || url.startsWith(`${appOrigin}/`);
}

/**
 * Where a link the renderer opens in a new window, or navigates away to,
 * should go: the browser for web URLs, the website for the app's paths, and
 * nowhere (null) for anything else (file:, javascript:, …).
 */
export function browserUrl(url: string, appOrigin: string, siteUrl: string): string | null {
    let target: URL;
    try {
        target = new URL(url);
    } catch {
        return null;
    }
    if (isAppUrl(url, appOrigin)) {
        return new URL(target.pathname + target.search + target.hash, siteUrl).toString();
    }
    return target.protocol === "https:" || target.protocol === "http:" || target.protocol === "mailto:" ? target.toString() : null;
}
