"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Corners } from "@/components/ui/Corners";
import { StatusLed, type LedStatus } from "@/components/ui/StatusLed";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { ActivityBranch } from "@/types/activity";
import type { PullRequest, PullRequestStatus } from "@/types/pullRequest";
import { branchDisplayName } from "@/lib/branchName";

/** A branch's on-screen name, marked when the branch has since been deleted. */
export function branchLabel(branch: ActivityBranch): string {
    const name = branchDisplayName(branch.name);
    return branch.is_deleted ? `${name} (deleted)` : name;
}

// a pull request is called a "proposal" on screen
export const PROPOSAL_STATUS: Record<PullRequestStatus, { label: string; led: LedStatus }> = {
    OPEN: { label: "Waiting", led: "active" },
    MERGED: { label: "Accepted", led: "idle" },
    CLOSED: { label: "Declined", led: "idle" },
};

export function ProposalStatus({ status }: { status: PullRequestStatus }) {
    return <StatusLed status={PROPOSAL_STATUS[status].led} label={PROPOSAL_STATUS[status].label} />;
}

function ProposalRow({ projectId, pullRequest }: { projectId: string; pullRequest: PullRequest }) {
    const author = pullRequest.author?.username ?? "Someone";
    return (
        <li className="border-b border-line last:border-b-0">
            <Link
                href={`/projects/pull-requests?id=${projectId}&pr=${pullRequest.id}`}
                className="group relative grid items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors duration-150 hover:bg-foreground/[0.03] sm:grid-cols-[minmax(0,1fr)_auto]"
            >
                <Corners reveal className="border-foreground dark:border-primary" />
                <div className="flex min-w-0 items-center gap-3">
                    <Avatar alt={author} name={author} className="size-9 rounded-full shrink-0" />
                    <div className="flex min-w-0 flex-col gap-1">
                        <p title={pullRequest.title} className="truncate font-bold">
                            {pullRequest.title}
                        </p>
                        <p className="flex flex-wrap min-w-0 items-center gap-1.5 text-sm text-foreground-muted">
                            <span className="truncate rounded bg-background-secondary px-1.5 font-mono text-xs">
                                {branchLabel(pullRequest.source_branch)}
                            </span>
                            <ArrowRight size={14} aria-label="into" className="shrink-0" />
                            <span className="truncate rounded bg-background-secondary px-1.5 font-mono text-xs">
                                {branchLabel(pullRequest.target_branch)}
                            </span>
                            <span className="shrink-0" title={formatDateTime(pullRequest.created_at)}>
                                · {author} · {formatTimeAgo(pullRequest.created_at)}
                            </span>
                        </p>
                    </div>
                </div>
                <ProposalStatus status={pullRequest.status} />
            </Link>
        </li>
    );
}

export function PullRequestList({ projectId, pullRequests }: { projectId: string; pullRequests: PullRequest[] }) {
    const newestFirst = [...pullRequests].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return (
        <ul className="border border-line">
            {newestFirst.map((pullRequest) => (
                <ProposalRow key={pullRequest.id} projectId={projectId} pullRequest={pullRequest} />
            ))}
        </ul>
    );
}
