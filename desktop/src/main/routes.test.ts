// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_ORIGIN, browserUrl, CONTENT_SECURITY_POLICY, rendererFile } from "./routes";

const ROOT = join("/opt", "stemhub", "renderer");
const SITE = "https://stemhub.fr";

describe("rendererFile", () => {
    it("serves the page shell for every route of the app", () => {
        expect(rendererFile(`${APP_ORIGIN}/dashboard`, ROOT)).toBe(join(ROOT, "index.html"));
        expect(rendererFile(`${APP_ORIGIN}/projects/history?id=p1`, ROOT)).toBe(join(ROOT, "index.html"));
        expect(rendererFile(`${APP_ORIGIN}/`, ROOT)).toBe(join(ROOT, "index.html"));
    });

    it("serves the built files themselves", () => {
        expect(rendererFile(`${APP_ORIGIN}/assets/index-abc.js`, ROOT)).toBe(join(ROOT, "assets", "index-abc.js"));
        expect(rendererFile(`${APP_ORIGIN}/fonts/syne%20latin.woff2`, ROOT)).toBe(join(ROOT, "fonts", "syne latin.woff2"));
    });

    it("never serves a file outside the renderer", () => {
        // the URL itself drops dot segments at the root
        expect(rendererFile(`${APP_ORIGIN}/%2e%2e/%2e%2e/secrets.json`, ROOT)).toBe(join(ROOT, "secrets.json"));
        // encoded slashes only become a path once decoded
        expect(rendererFile(`${APP_ORIGIN}/..%2f..%2fsecrets.json`, ROOT)).toBe(join(ROOT, "index.html"));
    });
});

describe("browserUrl", () => {
    it("sends the app's own paths to the website", () => {
        expect(browserUrl(`${APP_ORIGIN}/terms`, APP_ORIGIN, SITE)).toBe("https://stemhub.fr/terms");
        expect(browserUrl("http://localhost:5173/privacy#cookies", "http://localhost:5173", SITE)).toBe("https://stemhub.fr/privacy#cookies");
    });

    it("opens web links as they are", () => {
        expect(browserUrl("https://github.com/stemhub-org", APP_ORIGIN, SITE)).toBe("https://github.com/stemhub-org");
        expect(browserUrl("mailto:team@stemhub.fr", APP_ORIGIN, SITE)).toBe("mailto:team@stemhub.fr");
    });

    it("opens nothing else", () => {
        expect(browserUrl("file:///etc/passwd", APP_ORIGIN, SITE)).toBeNull();
        expect(browserUrl("javascript:alert(1)", APP_ORIGIN, SITE)).toBeNull();
        expect(browserUrl("not a url", APP_ORIGIN, SITE)).toBeNull();
    });
});

describe("CONTENT_SECURITY_POLICY", () => {
    it("runs no code but the app's own, and talks only to the API", () => {
        expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self';");
        expect(CONTENT_SECURITY_POLICY).not.toMatch(/script-src[^;]*unsafe/);
        expect(CONTENT_SECURITY_POLICY).toContain("connect-src 'self' https: http://localhost:*");
        expect(CONTENT_SECURITY_POLICY).toContain("object-src 'none'");
    });
});
