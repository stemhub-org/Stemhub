// The Overview's idea of a "session": what moved since the user last opened it.
// The last visit is kept in this browser only, never sent to the server.

import type { ActivityItem, ActivityType } from "@/types/activity";

const KEY = "stemhub.last-session";
const HOUR = 60 * 60 * 1000;
// a visit a minute ago would show an empty timeline, one a year ago an unreadable one
const MIN_WINDOW = 12 * HOUR;
const MAX_WINDOW = 7 * 24 * HOUR;

export function lastSessionAt(): Date | null {
    try {
        const stored = localStorage.getItem(KEY);
        const date = stored ? new Date(stored) : null;
        return date && !Number.isNaN(date.getTime()) ? date : null;
    } catch {
        return null;
    }
}

export function rememberSession(at: Date): void {
    try {
        localStorage.setItem(KEY, at.toISOString());
    } catch {
        // storage full or blocked: the next visit just shows the last 12 hours
    }
}

export function forgetLastSession(): void {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // nothing to forget
    }
}

/** When the timeline starts: the last visit, but at least 12 hours and at most 7 days ago. */
export function sessionStart(lastSession: Date | null, now: Date): Date {
    const since = lastSession?.getTime() ?? 0;
    const clamped = Math.min(now.getTime() - MIN_WINDOW, Math.max(now.getTime() - MAX_WINDOW, since));
    return new Date(clamped);
}

/** Monday 00:00, local time. */
export function startOfWeek(now: Date): Date {
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return monday;
}

export interface ProjectActivity {
    projectId: string;
    items: ActivityItem[];
}

export interface WeekRecap {
    versions: number;
    projects: number;
    accepted: number;
    branches: number;
}

const after = (item: ActivityItem, since: Date) => new Date(item.occurred_at) >= since;

export function weekRecap(feeds: ProjectActivity[], since: Date): WeekRecap {
    const recap: WeekRecap = { versions: 0, projects: 0, accepted: 0, branches: 0 };
    for (const feed of feeds) {
        const recent = feed.items.filter((item) => after(item, since));
        if (recent.length) recap.projects += 1;
        for (const item of recent) {
            if (item.type === "version_saved") recap.versions += 1;
            else if (item.type === "pull_request_merged") recap.accepted += 1;
            else if (item.type === "branch_created") recap.branches += 1;
        }
    }
    return recap;
}

/** What the timeline draws; deletions and closed proposals are left out. */
export const TIMELINE_TYPES: readonly ActivityType[] = ["version_saved", "branch_created", "pull_request_opened", "pull_request_merged"];

export interface Lane {
    projectId: string;
    /** oldest first */
    items: ActivityItem[];
}

/** One lane per project that moved since `since`, the most recently active first. */
export function timelineLanes(feeds: ProjectActivity[], since: Date, max: number): Lane[] {
    return feeds
        .map((feed) => ({
            projectId: feed.projectId,
            items: feed.items
                .filter((item) => TIMELINE_TYPES.includes(item.type) && after(item, since))
                .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)),
        }))
        .filter((lane) => lane.items.length > 0)
        .sort((a, b) => b.items[b.items.length - 1].occurred_at.localeCompare(a.items[a.items.length - 1].occurred_at))
        .slice(0, max);
}
