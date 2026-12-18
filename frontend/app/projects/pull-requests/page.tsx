"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { DirectionLink } from "@/components/ui/DirectionLink";
import { ErrorState } from "@/components/ui/ErrorState";
import { errorMessage } from "@/lib/api";
import { projectRole, pullRequestActions } from "@/lib/pullRequestPermissions";
import {
    useAcceptPullRequest,
    useClosePullRequest,
    useCollaborators,
    useCurrentUser,
    useProjectActivity,
    usePullRequestDiff,
    usePullRequest,
    useProjectSummary,
} from "@/lib/queries";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { PullRequest } from "@/types/pullRequest";
import { ProjectPageHeader, ProjectPageHeaderSkeleton } from "../components/ProjectPageHeader";
import { ProjectTabs, projectTabHref } from "../components/ProjectTabs";
import { PullRequestDiff } from "../components/PullRequestDiff";
import { ProposalStatus, branchLabel } from "../components/PullRequestList";
import { branchDisplayName, MAIN_BRANCH } from "@/lib/branchName";

function ClosedLine({ pullRequest }: { pullRequest: PullRequest }) {
    if (!pullRequest.closed_at) return null;
    const verb = pullRequest.status === "MERGED" ? "Accepted" : "Declined";
    return (
        <p className="text-sm text-foreground-muted" title={formatDateTime(pullRequest.closed_at)}>
            {`${verb} ${formatTimeAgo(pullRequest.closed_at)}`}
        </p>
    );
}

function PullRequestActions({ projectId, pullRequest }: { projectId: string; pullRequest: PullRequest }) {
    const toast = useToast();
    const { data: currentUser } = useCurrentUser();
    const { data: collaborators } = useCollaborators(projectId);
    const { data: summary } = useProjectSummary(projectId, null);
    const closePullRequest = useClosePullRequest(projectId);
    const acceptPullRequest = useAcceptPullRequest(projectId);
    const [confirming, setConfirming] = useState(false);
    // Same cached request as the "Changes" section: no extra call.
    const { data: diff, isError: diffFailed } = usePullRequestDiff(pullRequest.id, pullRequest.status === "OPEN");

    const ownerId = summary?.summary.project.owner.id;
    const role = ownerId ? projectRole(ownerId, currentUser?.id, collaborators) : null;
    const { canClose, canAccept } = pullRequestActions(role, pullRequest.status);
    const failed = acceptPullRequest.error ?? closePullRequest.error;
    const busy = acceptPullRequest.isPending || closePullRequest.isPending;
    const source = branchLabel(pullRequest.source_branch);
    const target = branchLabel(pullRequest.target_branch);

    const accept = () =>
        acceptPullRequest.mutate(
            // Accept exactly the source version whose changes are on screen.
            { pullRequestId: pullRequest.id, reviewedSourceHeadId: diff?.head_version_id ?? null },
            {
                onSuccess: () => toast.success(`${source} is now in ${target}. Everything ${target} had before stays in its history.`),
                onSettled: () => setConfirming(false),
            },
        );
    const decline = () =>
        closePullRequest.mutate(pullRequest.id, { onSuccess: () => toast.success("Proposal declined. Nothing was changed.") });

    if (!canClose && !canAccept) return null;
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
                {canAccept && (
                    <Button
                        disabled={busy || diffFailed || !diff?.head_version_id || diff.status === "target_moved"}
                        onClick={() => setConfirming(true)}
                    >
                        Accept
                    </Button>
                )}
                {canClose && (
                    // flat next to the key, so the two don't read as boxes of different heights
                    <Button variant="ghost" disabled={busy} loading={closePullRequest.isPending} onClick={decline}>
                        Decline
                    </Button>
                )}
            </div>
            {failed && (
                <p role="alert" className="text-sm text-signal-text">
                    {errorMessage(failed, "Couldn't update the proposal")}
                </p>
            )}
            <Dialog
                open={confirming}
                onClose={() => setConfirming(false)}
                title="Accept proposal"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setConfirming(false)}>
                            Cancel
                        </Button>
                        <Button loading={acceptPullRequest.isPending} onClick={accept}>
                            Bring it into {target}
                        </Button>
                    </>
                }
            >
                <p className="text-foreground-muted">
                    {target} gets a new version, the latest one of {source}. Everything saved on {target} before stays in
                    its history.
                </p>
            </Dialog>
        </div>
    );
}

/**
 * What the proposal changes. Only an open one has pending changes to compare:
 * a declined one applied nothing, and an accepted one is already a version in
 * the target branch's history.
 */
function PullRequestChanges({ projectId, pullRequest }: { projectId: string; pullRequest: PullRequest }) {
    const targetName = branchLabel(pullRequest.target_branch);
    if (pullRequest.status === "OPEN") {
        return <PullRequestDiff pullRequestId={pullRequest.id} targetName={targetName} sourceName={branchLabel(pullRequest.source_branch)} />;
    }
    if (pullRequest.status === "CLOSED") {
        return <p className="border border-line p-5 text-foreground-muted lg:p-7">This proposal was declined: nothing was changed.</p>;
    }
    return (
        <p className="border border-line p-5 text-foreground-muted lg:p-7">
            {`The accepted changes are a version in the history of ${targetName}. `}
            <Link
                href={`/projects/history?id=${projectId}&branch_id=${pullRequest.target_branch_id}`}
                className="font-bold text-foreground underline underline-offset-4 hover:no-underline"
            >
                See history
            </Link>
        </p>
    );
}

function PullRequestContent({ projectId, pullRequestId }: { projectId: string; pullRequestId: string }) {
    const { data: pullRequest, isPending, isError, error, refetch } = usePullRequest(pullRequestId);

    if (isPending) return <div aria-hidden="true" className="h-64 bg-foreground/[0.04]" />;
    if (isError) return <ErrorState title="Couldn't load this proposal" error={error} onRetry={() => void refetch()} />;

    const author = pullRequest.author?.username ?? "Someone";
    return (
        <>
            <section aria-labelledby="proposal-title" className="flex flex-col gap-5 border border-line p-5 sm:p-6 lg:p-8">
                <ProposalStatus status={pullRequest.status} />
                <h2 id="proposal-title" className="text-2xl font-extrabold break-words">
                    {pullRequest.title}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="inverse">{branchLabel(pullRequest.source_branch)}</Badge>
                    <ArrowRight size={16} aria-label="into" />
                    <Badge>{branchLabel(pullRequest.target_branch)}</Badge>
                </div>
                <div className="flex items-center gap-3">
                    <Avatar alt={author} name={author} className="size-8 shrink-0" />
                    <div className="flex flex-col">
                        <p className="text-sm" title={formatDateTime(pullRequest.created_at)}>
                            <strong>{author}</strong> proposed it {formatTimeAgo(pullRequest.created_at)}
                        </p>
                        <ClosedLine pullRequest={pullRequest} />
                    </div>
                </div>
                {pullRequest.description && (
                    <p className="border-l-2 border-foreground pl-4 whitespace-pre-wrap">{pullRequest.description}</p>
                )}
                <PullRequestActions projectId={projectId} pullRequest={pullRequest} />
            </section>
            <PullRequestChanges projectId={projectId} pullRequest={pullRequest} />
        </>
    );
}

function PullRequestPageContent() {
    const params = useSearchParams();
    const projectId = params.get("id") ?? "";
    const pullRequestId = params.get("pr");
    const { data: summary } = useProjectSummary(projectId, null);
    const { data: currentUser } = useCurrentUser();
    const { data: activity } = useProjectActivity(projectId);
    const project = summary?.summary.project;

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-12">
            <div className="flex flex-col gap-8">
                {project ? (
                    <ProjectPageHeader
                        ownerUsername={project.owner.username}
                        projectName={project.name}
                        branchName={branchDisplayName(summary.summary.branches.find((branch) => branch.id === summary.branchId)?.name ?? MAIN_BRANCH)}
                        description={project.description || ""}
                        versionCount={activity?.total_versions}
                    />
                ) : (
                    <ProjectPageHeaderSkeleton />
                )}
                <ProjectTabs projectId={projectId} active="pull-requests" showSettings={currentUser?.id === project?.owner.id} />
            </div>
            {/* the way back stays with the proposal it leads away from */}
            <div className="flex flex-col gap-6">
                <DirectionLink href={projectTabHref(projectId, "pull-requests")} back>
                    All proposals
                </DirectionLink>
                {pullRequestId ? (
                    <PullRequestContent projectId={projectId} pullRequestId={pullRequestId} />
                ) : (
                    <p className="text-foreground-muted">This proposal doesn&apos;t exist.</p>
                )}
            </div>
        </div>
    );
}

/** One pull request, called a "proposal" on screen. */
export default function PullRequestPage() {
    return (
        <Suspense fallback={<div aria-hidden="true" className="mx-auto h-96 max-w-7xl bg-foreground/[0.04]" />}>
            <PullRequestPageContent />
        </Suspense>
    );
}
