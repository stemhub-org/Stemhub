import type { ActivityItem, ActivityType } from "@/types/activity";
import { branchDisplayName } from "@/lib/branchName";

export interface ActivityText {
    /** What happened, e.g. "jb saved a version on Original Mix". */
    title: string;
    /** The version message or proposal title, when there is one. */
    detail: string | null;
    /** Secondary facts: the DAW and source file, or the proposal's variations. */
    meta: string | null;
}

function joinPresent(parts: (string | null | undefined)[], separator: string): string | null {
    const present = parts.filter((part): part is string => Boolean(part));
    return present.length > 0 ? present.join(separator) : null;
}

/** Plain-words description of one activity item, using the glossary's terms. */
export function describeActivity(item: ActivityItem): ActivityText {
    const who = item.actor?.username ?? "Someone";
    const actor = item.actor?.username ?? null;
    const branchName = item.branch ? branchDisplayName(item.branch.name) : "a deleted variation";
    const version = item.version;
    const pullRequest = item.pull_request;
    const pullRequestMeta = pullRequest
        ? `${branchDisplayName(pullRequest.source_branch.name)} → ${branchDisplayName(pullRequest.target_branch.name)}`
        : null;

    switch (item.type) {
        case "version_saved":
            return {
                title: `${who} saved a version on ${branchName}`,
                detail: version?.message ?? null,
                meta: joinPresent([version?.source_daw, version?.source_project_filename], " · "),
            };
        case "version_deleted":
            return {
                title: actor ? `${actor} deleted a version on ${branchName}` : `A version was deleted on ${branchName}`,
                detail: version?.message ?? null,
                meta: null,
            };
        case "branch_created":
            return {
                title: actor ? `${actor} created variation ${branchName}` : `Variation ${branchName} was created`,
                detail: null,
                meta: null,
            };
        case "branch_deleted":
            return {
                title: actor ? `${actor} deleted variation ${branchName}` : `Variation ${branchName} was deleted`,
                detail: null,
                meta: null,
            };
        case "pull_request_opened":
            return { title: `${who} proposed a variation`, detail: pullRequest?.title ?? null, meta: pullRequestMeta };
        case "pull_request_merged":
            return { title: `${who} accepted a proposal`, detail: pullRequest?.title ?? null, meta: pullRequestMeta };
        case "pull_request_closed":
            return { title: `${who} declined a proposal`, detail: pullRequest?.title ?? null, meta: pullRequestMeta };
    }
}

export interface ActivityDay {
    /** "Today", "Yesterday", or the local date. */
    label: string;
    items: ActivityItem[];
}

function localDayKey(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** Groups items (already newest first) by local day, keeping their order. */
export function groupActivityByDay(items: ActivityItem[], now: Date = new Date()): ActivityDay[] {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const todayKey = localDayKey(now);
    const yesterdayKey = localDayKey(yesterday);

    const days: ActivityDay[] = [];
    let currentKey: string | null = null;
    for (const item of items) {
        const date = new Date(item.occurred_at);
        const key = localDayKey(date);
        if (key !== currentKey) {
            const label =
                key === todayKey
                    ? "Today"
                    : key === yesterdayKey
                      ? "Yesterday"
                      : date.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });
            days.push({ label, items: [] });
            currentKey = key;
        }
        days[days.length - 1].items.push(item);
    }
    return days;
}

export interface ActivityFilter {
    id: "all" | "versions" | "branches" | "pull-requests";
    label: string;
    /** The types it keeps; null keeps them all. */
    types: readonly ActivityType[] | null;
}

export const ACTIVITY_FILTERS: readonly ActivityFilter[] = [
    { id: "all", label: "All", types: null },
    { id: "versions", label: "Versions", types: ["version_saved", "version_deleted"] },
    { id: "branches", label: "Variations", types: ["branch_created", "branch_deleted"] },
    {
        id: "pull-requests",
        label: "Proposals",
        types: ["pull_request_opened", "pull_request_merged", "pull_request_closed"],
    },
];
