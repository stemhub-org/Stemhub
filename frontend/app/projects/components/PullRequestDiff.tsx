"use client";

import { ErrorState } from "@/components/ui/ErrorState";
import { mixerDiffSummaryLine } from "@/lib/mixerDiff";
import { usePullRequestDiff } from "@/lib/queries";
import type { PullRequestMixerDiff } from "@/types/pullRequest";
import { ChangeRows } from "./ChangeRows";

interface PullRequestDiffProps {
    pullRequestId: string;
    /** Variation that would receive the changes. */
    targetName: string;
    /** Variation being proposed. */
    sourceName: string;
}

/** Why there is nothing to compare, for every status other than "compared". */
function statusMessage(diff: PullRequestMixerDiff, targetName: string, sourceName: string): string {
    switch (diff.status) {
        case "no_source_version":
            return `Pas encore de version dans «\u00a0${sourceName}\u00a0»\u00a0: il n’y a rien à accepter.`;
        case "no_target_version":
            return `Pas encore de version dans «\u00a0${targetName}\u00a0»\u00a0: son historique commencera avec la dernière version de «\u00a0${sourceName}\u00a0».`;
        case "target_moved":
            return `De nouvelles versions sont arrivées dans «\u00a0${targetName}\u00a0» depuis cette proposition\u00a0: elle ne peut plus être acceptée. Envoie une nouvelle proposition.`;
        default:
            return "Impossible de comparer ces versions.";
    }
}

/** The mixer changes accepting an open proposal would apply. */
export function PullRequestDiff({ pullRequestId, targetName, sourceName }: PullRequestDiffProps) {
    const { data, isPending, isError, error, refetch } = usePullRequestDiff(pullRequestId, true);

    return (
        <section aria-labelledby="proposal-changes">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="proposal-changes" className="project-subtitle">
                    Ce que ça change
                </h2>
                {data?.summary && data.summary.total_changes > 0 && (
                    <span className="text-[13px] text-foreground-muted">{mixerDiffSummaryLine(data.summary)}</span>
                )}
            </div>
            {isPending ? (
                <div aria-hidden="true" className="mt-3 h-24 bg-foreground/[0.04]" />
            ) : isError ? (
                <ErrorState className="mt-3" title="Impossible de charger les changements" error={error} onRetry={() => void refetch()} />
            ) : data.status !== "compared" ? (
                <p className="mt-3 text-foreground-muted">{statusMessage(data, targetName, sourceName)}</p>
            ) : data.changes.length === 0 ? (
                <p className="mt-3 text-foreground-muted">Le mixeur est le même des deux côtés. Les changements sont ailleurs dans le projet.</p>
            ) : (
                <ChangeRows changes={data.changes} />
            )}
        </section>
    );
}
