"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { StatusLed } from "@/components/ui/StatusLed";
import { usePullRequestDiff, useProjectsPullRequests } from "@/lib/queries";
import { formatTimeAgo } from "@/lib/time";
import type { Project } from "@/types/project";
import type { PullRequest } from "@/types/pullRequest";
import { branchDisplayName } from "@/lib/branchName";

const SHOWN = 4;

/** Open proposals on the user's own projects: the only thing the page asks them to do. */
export function ProposalTickets({ projects }: { projects: Project[] }) {
    const queries = useProjectsPullRequests(projects.map((project) => project.id));
    const loading = queries.some((query) => query.isPending);
    const open = queries
        .flatMap((query) => query.data ?? [])
        .filter((proposal) => proposal.status === "OPEN" && !proposal.is_deleted)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const nameOf = (projectId: string) => projects.find((project) => project.id === projectId)?.name ?? "Project";

    return (
        <section aria-labelledby="waiting-for-you" className="flex min-w-0 flex-col gap-3.5">
            <div className="flex items-center justify-between gap-4">
                <h2 id="waiting-for-you" className="flex items-center gap-2.5 caps-label text-foreground">
                    <span aria-hidden="true" className={open.length ? "size-2 lime-marker" : "size-2 bg-foreground-muted/40"} />
                    Waiting for you
                </h2>
                {open.length > 0 && <StatusLed status="idle" label={`${open.length} ${open.length === 1 ? "proposal" : "proposals"}`} />}
            </div>
            {loading && <div aria-hidden="true" className="h-56 bg-foreground/[0.04]" />}
            {!loading && open.length === 0 && (
                <p className="flex flex-1 items-center border border-line p-5 text-foreground-muted lg:p-7">Nothing waiting. Go make some noise.</p>
            )}
            {open.length > 0 && (
                <ul className="grid flex-1 gap-4 md:grid-cols-2">
                    {open.slice(0, SHOWN).map((proposal) => (
                        <Ticket key={proposal.id} proposal={proposal} projectName={nameOf(proposal.project_id)} />
                    ))}
                </ul>
            )}
            {open.length > SHOWN && <p className="text-sm text-foreground-muted">{open.length - SHOWN} more in your projects&apos; Proposals tab.</p>}
        </section>
    );
}

function Ticket({ proposal, projectName }: { proposal: PullRequest; projectName: string }) {
    const { data: diff } = usePullRequestDiff(proposal.id, true);
    const summary = diff?.status === "compared" ? diff.summary : null;
    const author = proposal.author?.username ?? "someone";

    return (
        <li className="flex min-w-0 flex-col gap-3.5 border border-t-[3px] border-line border-t-primary bg-foreground/[0.02] p-5">
            <div className="flex min-w-0 justify-between gap-3 caps-label text-foreground-muted">
                <span className="truncate" title={projectName}>
                    {projectName}
                </span>
                <span className="shrink-0">{formatTimeAgo(proposal.created_at)}</span>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
                <p className="truncate text-xl font-extrabold" title={`${branchDisplayName(proposal.source_branch.name)} → ${branchDisplayName(proposal.target_branch.name)}`}>
                    {branchDisplayName(proposal.source_branch.name)} <span className="text-foreground-muted">→</span>{" "}
                    {branchDisplayName(proposal.target_branch.name)}
                </p>
                <p className="flex min-w-0 items-center gap-2 text-sm text-foreground-muted">
                    <Avatar alt={author} name={author} className="size-6 shrink-0" />
                    <span className="truncate">proposed by {author}</span>
                </p>
            </div>
            {summary && (
                <p className="flex flex-wrap gap-2">
                    <span className="inline-flex h-6 items-center bg-primary px-2 caps-label text-primary-foreground">
                        {summary.inserts_changed} {summary.inserts_changed === 1 ? "insert" : "inserts"}
                    </span>
                    <span className="inline-flex h-6 items-center border border-line px-2 caps-label text-foreground-muted">
                        {summary.parameter_changes} {summary.parameter_changes === 1 ? "setting" : "settings"}
                    </span>
                </p>
            )}
            <p className="line-clamp-2 border-t border-line pt-3 text-sm">{proposal.title}</p>
            <Link
                href={`/projects/pull-requests?id=${proposal.project_id}&pr=${proposal.id}`}
                className={`${buttonClasses("secondary", "sm")} mt-auto self-start`}
            >
                Review
                <ArrowRight size={14} aria-hidden="true" />
            </Link>
        </li>
    );
}
