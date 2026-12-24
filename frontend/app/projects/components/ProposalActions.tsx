"use client";

import { useState, type ReactNode } from "react";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { errorMessage } from "@/lib/api";
import { MAIN_BRANCH } from "@/lib/branchName";
import { pullRequestActions, type ProjectRole } from "@/lib/pullRequestPermissions";
import { useAcceptPullRequest, useClosePullRequest, usePullRequestDiff } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { PullRequest } from "@/types/pullRequest";
import { branchLabel } from "./PullRequestList";

/** "le mix original" inside a sentence, or the variation's own name. */
const inSentence = (branch: PullRequest["target_branch"]) => (branch.name === MAIN_BRANCH ? "le mix original" : branchLabel(branch));

interface ProposalActionsProps {
    projectId: string;
    pullRequest: PullRequest;
    role: ProjectRole;
    /** shown between the two answers, e.g. the link to compare */
    children?: ReactNode;
    /** at the top of a page: declining gets a frame and comes first, accepting ends the row */
    header?: boolean;
}

/** Accept or decline an open proposal, for those who may. */
export function ProposalActions({ projectId, pullRequest, role, children, header = false }: ProposalActionsProps) {
    const toast = useToast();
    const closePullRequest = useClosePullRequest(projectId);
    const acceptPullRequest = useAcceptPullRequest(projectId);
    const [confirming, setConfirming] = useState(false);
    const { canClose, canAccept } = pullRequestActions(role, pullRequest.status);
    // Same cached request as the comparison: no extra call.
    const { data: diff, isError: diffFailed } = usePullRequestDiff(pullRequest.id, canAccept);

    const failed = acceptPullRequest.error ?? closePullRequest.error;
    const busy = acceptPullRequest.isPending || closePullRequest.isPending;
    const source = branchLabel(pullRequest.source_branch);
    const target = inSentence(pullRequest.target_branch);

    const accept = () =>
        acceptPullRequest.mutate(
            // Accept exactly the source version whose changes are on screen.
            { pullRequestId: pullRequest.id, reviewedSourceHeadId: diff?.head_version_id ?? null },
            {
                onSuccess: () => toast.success(`${source} est maintenant dans ${target}. Les versions d’avant restent dans l’historique.`),
                onSettled: () => setConfirming(false),
            },
        );
    const decline = () => closePullRequest.mutate(pullRequest.id, { onSuccess: () => toast.success("Proposition refusée. Rien n’a changé.") });

    return (
        <div className="flex flex-col gap-3">
            <div className={cn("flex flex-wrap items-center gap-2", header && "flex-row-reverse")}>
                {canAccept && (
                    <Button
                        disabled={busy || diffFailed || !diff?.head_version_id || diff.status === "target_moved"}
                        onClick={() => setConfirming(true)}
                    >
                        Accepter
                    </Button>
                )}
                {children}
                {canClose && (
                    <Button variant={header ? "secondary" : "ghost"} disabled={busy} loading={closePullRequest.isPending} onClick={decline}>
                        Refuser
                    </Button>
                )}
            </div>
            {failed && (
                <p role="alert" className="text-sm text-signal-text">
                    {errorMessage(failed, "Impossible de mettre à jour la proposition.")}
                </p>
            )}
            <Dialog
                open={confirming}
                onClose={() => setConfirming(false)}
                title="Accepter la proposition"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setConfirming(false)}>
                            Annuler
                        </Button>
                        <Button loading={acceptPullRequest.isPending} onClick={accept}>
                            Intégrer la variante
                        </Button>
                    </>
                }
            >
                <p className="text-foreground-muted">
                    La dernière version de {source} devient la nouvelle version dans {target}. Tout ce qui était enregistré avant reste dans
                    l’historique.
                </p>
            </Dialog>
        </div>
    );
}
