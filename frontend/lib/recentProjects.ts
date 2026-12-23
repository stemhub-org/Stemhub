// The projects opened last in this browser, most recent first. Kept locally, never sent to the server.

const KEY = "stemhub.recent-projects";
const LIMIT = 10;

export function recentProjectIds(): string[] {
    try {
        const ids = JSON.parse(localStorage.getItem(KEY) ?? "[]");
        return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
    } catch {
        return [];
    }
}

export function rememberProject(id: string): void {
    try {
        const ids = [id, ...recentProjectIds().filter((other) => other !== id)].slice(0, LIMIT);
        localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
        // storage full or blocked: the dashboard just won't know the last project opened
    }
}

export function forgetRecentProjects(): void {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // nothing to forget
    }
}
