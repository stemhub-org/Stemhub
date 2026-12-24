// The desktop app's installers, from the releases of stemhub-org/stemhub-desktop on GitHub.
// For server components only: GitHub's answer is kept for ten minutes, for every visitor.
const REPOSITORY = "stemhub-org/stemhub-desktop";
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
const INSTALLERS_URL = `https://github.com/${REPOSITORY}/releases/download/`;
const TIMEOUT_MS = 5000;

export interface Installer {
    url: string;
    /** in bytes */
    size: number;
}

export type AppRelease =
    | { status: "published"; version: string; mac: Installer | null; windows: Installer | null }
    | { status: "none" }
    /** GitHub didn't answer: there may be one */
    | { status: "unknown" };

/** The app's latest published release; drafts don't count. */
export async function latestAppRelease(): Promise<AppRelease> {
    try {
        const response = await fetch(LATEST_RELEASE_API, {
            headers: { Accept: "application/vnd.github+json" },
            signal: AbortSignal.timeout(TIMEOUT_MS),
            next: { revalidate: 600 },
        });
        if (response.status === 404) return { status: "none" };
        if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
        return readRelease(await response.json());
    } catch (error) {
        console.error("Can't read the desktop app's latest release", error);
        return { status: "unknown" };
    }
}

function readRelease(body: unknown): AppRelease {
    const { tag_name: tag, assets } = (body ?? {}) as { tag_name?: unknown; assets?: unknown };
    if (typeof tag !== "string" || !Array.isArray(assets)) throw new Error("GitHub's answer isn't a release");
    const mac = findInstaller(assets, ".dmg");
    const windows = findInstaller(assets, ".exe");
    if (!mac && !windows) return { status: "none" };
    return { status: "published", version: tag.replace(/^v/, ""), mac, windows };
}

function findInstaller(assets: unknown[], extension: string): Installer | null {
    for (const asset of assets) {
        const { browser_download_url: url, size } = (asset ?? {}) as { browser_download_url?: unknown; size?: unknown };
        if (typeof url === "string" && typeof size === "number" && url.startsWith(INSTALLERS_URL) && url.endsWith(extension)) return { url, size };
    }
    return null;
}
