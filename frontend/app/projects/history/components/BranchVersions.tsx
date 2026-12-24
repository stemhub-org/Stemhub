import { Selection } from "@/components/StudioMotion";
import { branchDisplayName, MAIN_BRANCH } from "@/lib/branchName";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { HistoryVersion } from "./ArrangementView";

interface BranchVersionsProps {
    branchName: string;
    versions: HistoryVersion[];
    selectedId: string | null;
    onSelect: (versionId: string) => void;
}

/** The selected branch's history as a plain list: easier to scan than the arrangement on a small screen. */
export function BranchVersions({ branchName, versions, selectedId, onSelect }: BranchVersionsProps) {
    return (
        <section aria-labelledby="branch-versions" className="flex min-w-0 flex-col border border-line">
            <h2 id="branch-versions" className="flex min-w-0 gap-1 border-b border-line px-5 py-4 caps-label text-foreground-muted">
                <span className="shrink-0">{branchName === MAIN_BRANCH ? "Historique du" : "Historique de"}</span>
                <span title={branchDisplayName(branchName)} className="truncate text-foreground">
                    {branchName === MAIN_BRANCH ? "mix original" : branchName}
                </span>
            </h2>
            <ol className="version-line max-h-[28rem] overflow-y-auto">
                {versions.map(({ entry, label }) => {
                    const id = entry.version.id;
                    const savedAt = entry.version.created_at;
                    return (
                        <li key={id} className="border-b border-line last:border-b-0">
                            <button
                                type="button"
                                aria-current={id === selectedId ? "true" : undefined}
                                onClick={() => onSelect(id)}
                                className={cn(
                                    "grid min-h-11 w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-left text-sm transition-colors duration-150",
                                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                                    id === selectedId ? "is-current" : "hover:bg-foreground/[0.03]",
                                )}
                            >
                                {id === selectedId && <Selection group="version-row" />}
                                <span className="text-xs font-extrabold tabular-nums">{label}</span>
                                <span title={entry.version.message || undefined} className="truncate">
                                    {entry.version.message || "Sans message"}
                                </span>
                                <time dateTime={savedAt} title={formatDateTime(savedAt)} className="text-xs text-foreground-muted tabular-nums">
                                    {formatTimeAgo(savedAt)}
                                </time>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
