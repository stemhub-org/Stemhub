"use client";

import { ErrorState } from "@/components/ui/ErrorState";
import { changeLabel, formatChangeValue, insertLabel, mixerDiffSummaryLine } from "@/lib/mixerDiff";
import { usePullRequestDiff } from "@/lib/queries";
import type { MixerDiffChange } from "@/types/project";
import type { PullRequestMixerDiff } from "@/types/pullRequest";

interface PullRequestDiffProps {
    pullRequestId: string;
    /** Branch that would receive the changes (left column). */
    targetName: string;
    /** Branch being proposed (right column). */
    sourceName: string;
}

interface InsertGroup {
    label: string;
    changes: MixerDiffChange[];
}

/** Consecutive changes of the same insert, in the order the backend sent them. */
function groupByInsert(changes: MixerDiffChange[]): InsertGroup[] {
    const groups: InsertGroup[] = [];
    for (const change of changes) {
        const label = insertLabel(change);
        const last = groups[groups.length - 1];
        if (last && last.label === label) last.changes.push(change);
        else groups.push({ label, changes: [change] });
    }
    return groups;
}

/** Why there is no table, for every status other than "compared". */
function statusMessage(diff: PullRequestMixerDiff, targetName: string, sourceName: string): string {
    switch (diff.status) {
        case "no_source_version":
            return `${sourceName} has no version yet: there is nothing to accept.`;
        case "no_target_version":
            return `${targetName} has no version yet: accepting will start its history with the latest version of ${sourceName}.`;
        case "target_moved":
            return `${targetName} has new versions since this proposal was sent, so it can no longer be accepted. Send a new proposal to review them.`;
        default:
            return diff.status_message ?? "These versions can't be compared.";
    }
}

function ChangesTable({ changes, targetName, sourceName }: { changes: MixerDiffChange[]; targetName: string; sourceName: string }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
                <thead>
                    <tr className="border-b border-line caps-label text-foreground-muted">
                        <th scope="col" className="px-5 py-3">Change</th>
                        <th scope="col" className="w-1/3 px-5 py-3">{targetName} now</th>
                        <th scope="col" className="w-1/3 px-5 py-3">{sourceName}</th>
                    </tr>
                </thead>
                {groupByInsert(changes).map((group, groupIndex) => (
                    <tbody key={`${group.label}-${groupIndex}`} className="border-b border-line last:border-b-0">
                        <tr>
                            <th scope="rowgroup" colSpan={3} className="px-5 pt-4 pb-1 font-bold uppercase">
                                {group.label}
                            </th>
                        </tr>
                        {group.changes.map((change, index) => (
                            <tr key={`${change.type}-${change.slot_index ?? "insert"}-${index}`}>
                                <th scope="row" className="px-5 py-2 pl-9 font-normal text-foreground-muted">
                                    {changeLabel(change)}
                                </th>
                                <td className="px-5 py-2 text-foreground-muted tabular-nums">{formatChangeValue(change.before, change.type)}</td>
                                <td className="px-5 py-2 font-bold tabular-nums">{formatChangeValue(change.after, change.type)}</td>
                            </tr>
                        ))}
                    </tbody>
                ))}
            </table>
        </div>
    );
}

function DiffBody({ diff, targetName, sourceName }: { diff: PullRequestMixerDiff; targetName: string; sourceName: string }) {
    if (diff.status !== "compared") {
        return <p className="px-5 py-5 text-foreground-muted">{statusMessage(diff, targetName, sourceName)}</p>;
    }
    if (diff.changes.length === 0) {
        return <p className="px-5 py-5 text-foreground-muted">Same mixer on both sides. The changes are elsewhere in the project.</p>;
    }
    // A change that belongs to no insert (the project file itself) has no before/after to put in columns.
    const projectChanges = diff.changes.filter((change) => change.insert_index === null);
    const insertChanges = diff.changes.filter((change) => change.insert_index !== null);
    return (
        <>
            {projectChanges.map((change, index) => (
                <p key={`${change.type}-${index}`} className="border-b border-line px-5 py-4 text-foreground-muted">
                    {change.message}
                </p>
            ))}
            {insertChanges.length > 0 && <ChangesTable changes={insertChanges} targetName={targetName} sourceName={sourceName} />}
        </>
    );
}

/** The mixer changes accepting an open proposal would apply: target branch on the left, source on the right. */
export function PullRequestDiff({ pullRequestId, targetName, sourceName }: PullRequestDiffProps) {
    const { data, isPending, isError, error, refetch } = usePullRequestDiff(pullRequestId, true);

    return (
        <section aria-labelledby="proposal-changes" className="border border-line">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-4">
                <h2 id="proposal-changes" className="text-lg font-bold">
                    What changes in the mixer
                </h2>
                {data?.summary && data.summary.total_changes > 0 && (
                    <span className="caps-label text-foreground-muted tabular-nums">{mixerDiffSummaryLine(data.summary)}</span>
                )}
            </div>
            {isPending ? (
                <div aria-hidden="true" className="m-5 h-24 bg-foreground/[0.04]" />
            ) : isError ? (
                <div className="p-5">
                    <ErrorState title="Couldn't load the changes" error={error} onRetry={() => void refetch()} />
                </div>
            ) : (
                <DiffBody diff={data} targetName={targetName} sourceName={sourceName} />
            )}
        </section>
    );
}
