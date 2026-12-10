"use client";

import { useInfiniteQuery, useQueries } from "@tanstack/react-query";
import type { ActivityFeedPage, ActivityItem, ActivityType } from "@/types/activity";
import { ApiError, apiFetch } from "./api";
import { queryKeys } from "./queries";

export const ACTIVITY_PAGE_SIZE = 20;
// a busy week can be long: stop there rather than walk a whole project history
const MAX_PAGES_SINCE = 5;

export interface ActivityPageRequest {
    /** `next_cursor` of the previous page; omitted for the first one. */
    cursor?: string | null;
    /** Only these types; omitted or empty for every type. */
    types?: readonly ActivityType[] | null;
}

/** One page of a project's activity, newest first. */
export function fetchProjectActivityPage(
    projectId: string,
    { cursor, types }: ActivityPageRequest,
): Promise<ActivityFeedPage> {
    const params = new URLSearchParams({ limit: String(ACTIVITY_PAGE_SIZE) });
    if (cursor) params.set("cursor", cursor);
    for (const type of types ?? []) params.append("types", type);
    return apiFetch<ActivityFeedPage>(`/projects/${projectId}/activity?${params}`);
}

/** A project's activity feed, one page at a time (`fetchNextPage` loads older items). */
export function useProjectActivityFeed(projectId: string, types: readonly ActivityType[] | null) {
    return useInfiniteQuery<ActivityFeedPage, ApiError>({
        queryKey: queryKeys.projectActivityFeed(projectId, types),
        queryFn: ({ pageParam }) =>
            fetchProjectActivityPage(projectId, { cursor: pageParam as string | null, types }),
        initialPageParam: null,
        getNextPageParam: (lastPage) => lastPage.next_cursor,
    });
}

/** A project's activity since `since`, newest first, read page by page (five at most). */
export async function fetchProjectActivitySince(projectId: string, since: Date): Promise<ActivityItem[]> {
    const items: ActivityItem[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES_SINCE; page++) {
        const result = await fetchProjectActivityPage(projectId, { cursor });
        items.push(...result.items);
        const oldest = result.items.at(-1);
        if (!result.next_cursor || !oldest || new Date(oldest.occurred_at) < since) break;
        cursor = result.next_cursor;
    }
    return items.filter((item) => new Date(item.occurred_at) >= since);
}

/** Several projects' activity since the same date, one request chain per project. */
export function useProjectsActivitySince(projectIds: string[], since: Date) {
    return useQueries({
        queries: projectIds.map((projectId) => ({
            queryKey: queryKeys.projectActivitySince(projectId, since.toISOString()),
            queryFn: () => fetchProjectActivitySince(projectId, since),
        })),
    });
}
