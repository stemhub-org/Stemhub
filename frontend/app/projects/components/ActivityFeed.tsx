"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
    GitBranch,
    GitBranchPlus,
    GitMerge,
    GitPullRequest,
    GitPullRequestClosed,
    Save,
    Trash2,
} from "lucide-react";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingSteps } from "@/components/ui/LoadingSteps";
import { useProjectActivityFeed } from "@/lib/activityFeed";
import { ACTIVITY_FILTERS, describeActivity, groupActivityByDay } from "@/lib/activityText";
import type { ActivityFilter } from "@/lib/activityText";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { ActivityItem, ActivityType } from "@/types/activity";

const ICONS: Record<ActivityType, LucideIcon> = {
    version_saved: Save,
    version_deleted: Trash2,
    branch_created: GitBranchPlus,
    branch_deleted: GitBranch,
    pull_request_opened: GitPullRequest,
    pull_request_merged: GitMerge,
    pull_request_closed: GitPullRequestClosed,
};

function ActivityRow({ item }: { item: ActivityItem }) {
    const Icon = ICONS[item.type];
    const { title, detail, meta } = describeActivity(item);

    return (
        <li className="flex gap-3">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center border border-line text-foreground-muted">
                <Icon size={14} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2">
                    <p className="text-sm font-semibold">{title}</p>
                    <time
                        dateTime={item.occurred_at}
                        title={formatDateTime(item.occurred_at)}
                        className="shrink-0 text-xs text-foreground-muted"
                    >
                        {formatTimeAgo(item.occurred_at)}
                    </time>
                </div>
                {detail && <p className="mt-0.5 truncate text-sm text-foreground-muted">{detail}</p>}
                {meta && <p className="mt-0.5 truncate caps-label text-foreground-muted">{meta}</p>}
            </div>
        </li>
    );
}

interface ActivityFeedProps {
    projectId: string;
}

/** What happened in a project, newest first, with filters and paging. */
export function ActivityFeed({ projectId }: ActivityFeedProps) {
    const [filter, setFilter] = useState<ActivityFilter>(ACTIVITY_FILTERS[0]);
    const feed = useProjectActivityFeed(projectId, filter.types);
    const items = feed.data?.pages.flatMap((page) => page.items) ?? [];

    return (
        <section aria-labelledby="project-activity" className="flex flex-col gap-4 border border-line p-5 lg:p-7">
            <h2 id="project-activity" className="text-lg font-bold">
                Activity
            </h2>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter activity">
                {ACTIVITY_FILTERS.map((option) => {
                    const isActive = option.id === filter.id;
                    return (
                        <button
                            key={option.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => setFilter(option)}
                            className={`h-8 border px-2.5 caps-label transition-colors duration-150 ${
                                isActive
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-line text-foreground-muted hover:border-border-hover hover:text-foreground"
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>

            {feed.isError ? (
                <ErrorState
                    error={feed.error}
                    title="Couldn't load the activity"
                    onRetry={() => feed.refetch()}
                    className="p-6"
                />
            ) : feed.isPending ? (
                <div className="flex justify-center py-6">
                    <LoadingSteps label="Loading activity" />
                </div>
            ) : items.length === 0 ? (
                <p className="text-sm text-foreground-muted">
                    {filter.types ? "Nothing of this kind yet." : "Nothing has happened in this project yet."}
                </p>
            ) : (
                <div className="flex flex-col gap-5">
                    {groupActivityByDay(items).map((day) => (
                        <section key={day.label} aria-label={day.label} className="flex flex-col gap-3">
                            <h3 className="caps-label text-foreground-muted">
                                {day.label}
                            </h3>
                            <ul className="flex flex-col gap-4" role="list">
                                {day.items.map((item) => (
                                    <ActivityRow key={item.id} item={item} />
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            )}

            {feed.hasNextPage && (
                <button
                    type="button"
                    onClick={() => feed.fetchNextPage()}
                    disabled={feed.isFetchingNextPage}
                    className="h-9 self-start border border-line px-3 caps-label transition-colors duration-150 hover:border-border-hover disabled:opacity-40"
                >
                    {feed.isFetchingNextPage ? "Loading…" : "Load older activity"}
                </button>
            )}
        </section>
    );
}
