import { Badge } from "@/components/ui/Badge";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { MixerDiffChange } from "@/types/project";
import { changeCountOf, type HistoryVersion } from "./ArrangementView";

interface VersionDetailProps {
    version: HistoryVersion;
    branchName: string;
    /** label of the version it was compared with, e.g. "V3" */
    comparedToLabel?: string;
}

// FL Studio numbers the mixer from the Master (0)
const placeOf = (change: MixerDiffChange) => {
    if (change.insert_index === null) return "Project";
    if (change.insert_index === 0) return "Master";
    return change.insert_name || `Insert ${change.insert_index}`;
};

export function VersionDetail({ version, branchName, comparedToLabel }: VersionDetailProps) {
    const { entry, label } = version;
    const { author, created_at: savedAt, message, source_daw: daw, source_project_filename: file } = entry.version;
    const changes = changeCountOf(entry);

    return (
        <section aria-labelledby="version-detail" className="flex min-w-0 flex-col gap-6 border border-line p-5 sm:p-6 lg:p-8">
            <div className="flex min-w-0 flex-col gap-3">
                <Badge tone="inverse" className="w-fit">
                    {label} · {branchName}
                </Badge>
                <h2 id="version-detail" className="text-2xl font-extrabold break-words">
                    {message || "No message"}
                </h2>
                <p className="text-sm text-foreground-muted">
                    {author?.username ?? "Someone"} · saved{" "}
                    <time dateTime={savedAt} title={formatDateTime(savedAt)}>
                        {formatTimeAgo(savedAt)}
                    </time>
                    {daw && ` from ${daw}`}
                    {file && <span className="break-all"> · {file}</span>}
                </p>
            </div>

            <div className="flex flex-col gap-2">
                <h3 className="caps-label text-foreground-muted">
                    {changes === null
                        ? "Mixer"
                        : `Mixer · ${changes} ${changes === 1 ? "change" : "changes"}${comparedToLabel ? ` since ${comparedToLabel}` : ""}`}
                </h3>
                {entry.status === "initial" && (
                    <p className="text-foreground-muted">First version on this variation, nothing to compare it with yet.</p>
                )}
                {entry.status === "unsupported" && (
                    <p className="text-foreground-muted">{entry.status_message || "No mixer comparison for this version."}</p>
                )}
                {changes === 0 && (
                    <p className="text-foreground-muted">
                        Same mixer as {comparedToLabel ?? "the version before"}. The changes are elsewhere in the project.
                    </p>
                )}
                {entry.status === "compared" && entry.changes.length > 0 && (
                    <ul className="border-t border-line">
                        {entry.changes.map((change, index) => (
                            <li
                                key={`${change.type}-${change.insert_index}-${change.slot_index}-${index}`}
                                className="grid gap-x-4 gap-y-1 border-b border-line py-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]"
                            >
                                <span title={placeOf(change)} className="truncate font-bold uppercase">
                                    {placeOf(change)}
                                </span>
                                <span className="text-foreground-muted">{change.message}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <p className="border-t border-line pt-4 text-sm text-foreground-muted">
                {label} is safe on StemHub. To work from it again, reopen it from the StemHub plugin in FL Studio.
            </p>
        </section>
    );
}
