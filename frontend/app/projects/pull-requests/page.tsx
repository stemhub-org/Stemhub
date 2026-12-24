"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { ErrorState } from "@/components/ui/ErrorState";
import { useProjectSummary, usePullRequest } from "@/lib/queries";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { PullRequest } from "@/types/pullRequest";
import { useProjectRole } from "../components/ProjectFrame";
import { projectTabHref } from "../components/ProjectTabs";
import { ProposalActions } from "../components/ProposalActions";
import { PullRequestDiff } from "../components/PullRequestDiff";
import { ProposalStatus, branchLabel } from "../components/PullRequestList";

/**
 * What the proposal changes. Only an open one has pending changes to compare:
 * a declined one applied nothing, and an accepted one is already a version in
 * the target branch's history.
 */
function PullRequestChanges({ projectId, pullRequest }: { projectId: string; pullRequest: PullRequest }) {
    if (pullRequest.status === "OPEN") {
        return (
            <PullRequestDiff
                pullRequestId={pullRequest.id}
                targetName={branchLabel(pullRequest.target_branch)}
                sourceName={branchLabel(pullRequest.source_branch)}
            />
        );
    }
    const closedAt = pullRequest.closed_at;
    const when = closedAt && <time dateTime={closedAt} title={formatDateTime(closedAt)}>{formatTimeAgo(closedAt)}</time>;
    if (pullRequest.status === "CLOSED") {
        return <p className="text-foreground-muted">Refusée {when}. Rien n’a changé.</p>;
    }
    return (
        <p className="text-foreground-muted">
            Acceptée {when}. Les changements sont dans une version de l’historique.{" "}
            <Link href={`/projects/history?id=${projectId}&branch_id=${pullRequest.target_branch_id}`} className="project-more">
                Voir l’historique
            </Link>
        </p>
    );
}

function PullRequestContent({ projectId, pullRequestId }: { projectId: string; pullRequestId: string }) {
    const { data: pullRequest, isPending, isError, error, refetch } = usePullRequest(pullRequestId);
    const { data: summary } = useProjectSummary(projectId, null);
    const project = summary?.summary.project;
    const { role } = useProjectRole(project);

    if (isPending) return <div aria-hidden="true" className="h-64 bg-foreground/[0.04]" />;
    if (isError) return <ErrorState title="Impossible de charger cette proposition" error={error} onRetry={() => void refetch()} />;

    const author = pullRequest.author?.username ?? "Quelqu’un";
    return (
        <>
            <header className="project-head">
                <div className="min-w-0 flex-1">
                    <h1 className="project-title">{pullRequest.title}</h1>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-foreground-muted">
                        <Avatar alt="" name={author} className="size-8 rounded-full" />
                        <span title={formatDateTime(pullRequest.created_at)}>
                            {author} · {formatTimeAgo(pullRequest.created_at)}
                            {project && ` · ${project.name}`}
                        </span>
                        <span className="flex items-center gap-1.5">
                            {branchLabel(pullRequest.source_branch)}
                            <ArrowRight size={13} aria-label="vers" />
                            {branchLabel(pullRequest.target_branch)}
                        </span>
                        <ProposalStatus status={pullRequest.status} />
                    </div>
                    {pullRequest.description && <p className="project-about whitespace-pre-wrap">{pullRequest.description}</p>}
                </div>
                <ProposalActions projectId={projectId} pullRequest={pullRequest} role={role} header />
            </header>
            <PullRequestChanges projectId={projectId} pullRequest={pullRequest} />
        </>
    );
}

function PullRequestPageContent() {
    const params = useSearchParams();
    const projectId = params.get("id") ?? "";
    const pullRequestId = params.get("pr");

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <Link href={projectTabHref(projectId, "pull-requests")} className="flex w-fit items-center gap-2 text-[13px] font-semibold">
                <ArrowLeft size={14} aria-hidden="true" />
                Toutes les propositions
            </Link>
            {pullRequestId ? (
                <PullRequestContent projectId={projectId} pullRequestId={pullRequestId} />
            ) : (
                <p className="text-foreground-muted">Cette proposition n’existe pas.</p>
            )}
        </div>
    );
}

/** One pull request, called a "proposition" on screen: what a variation changes, and the answer to give. */
export default function PullRequestPage() {
    return (
        <Suspense fallback={<div aria-hidden="true" className="mx-auto h-96 max-w-7xl bg-foreground/[0.04]" />}>
            <PullRequestPageContent />
        </Suspense>
    );
}
