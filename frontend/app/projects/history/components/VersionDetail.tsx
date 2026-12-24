import { Badge } from "@/components/ui/Badge";
import { branchDisplayName } from "@/lib/branchName";
import { plural } from "@/lib/format";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import { ChangeRows } from "../../components/ChangeRows";
import { changeCountOf, type HistoryVersion } from "./ArrangementView";

interface VersionDetailProps {
    version: HistoryVersion;
    branchName: string;
    /** label of the version it was compared with, e.g. "V3" */
    comparedToLabel?: string;
}

export function VersionDetail({ version, branchName, comparedToLabel }: VersionDetailProps) {
    const { entry, label } = version;
    const { author, created_at: savedAt, message, source_daw: daw, source_project_filename: file } = entry.version;
    const changes = changeCountOf(entry);

    return (
        <section aria-labelledby="version-detail" className="flex min-w-0 flex-col gap-6 border border-line p-5 sm:p-6 lg:p-8">
            <div className="flex min-w-0 flex-col gap-3">
                <Badge tone="inverse" className="w-fit">
                    {label} · {branchDisplayName(branchName)}
                </Badge>
                <h2 id="version-detail" className="text-2xl font-extrabold break-words">
                    {message || "Sans message"}
                </h2>
                <p className="version-saved text-sm text-foreground-muted">
                    {author?.username ?? "Quelqu’un"} · enregistrée{" "}
                    <time dateTime={savedAt} title={formatDateTime(savedAt)}>
                        {formatTimeAgo(savedAt)}
                    </time>
                    {daw && ` depuis ${daw}`}
                    {file && <span className="break-all"> · {file}</span>}
                </p>
            </div>

            <div className="flex flex-col gap-2">
                <h3 className="caps-label text-foreground-muted">
                    {changes === null
                        ? "Mixeur"
                        : `Mixeur · ${plural(changes, "changement")}${comparedToLabel ? ` depuis ${comparedToLabel}` : ""}`}
                </h3>
                {entry.status === "initial" && (
                    <p className="text-foreground-muted">Première version de cette variante : rien à comparer pour l’instant.</p>
                )}
                {entry.status === "unsupported" && (
                    <p className="text-foreground-muted">Impossible de comparer le mixeur de cette version.</p>
                )}
                {changes === 0 && (
                    <p className="text-foreground-muted">
                        Même mixeur que {comparedToLabel ?? "la version d’avant"}. Les changements sont ailleurs dans le projet.
                    </p>
                )}
                {entry.status === "compared" && entry.changes.length > 0 && (
                    <ChangeRows changes={entry.changes} />
                )}
            </div>

            <p className="text-sm text-foreground-muted">
                {label} est en sécurité sur StemHub. Pour repartir de cette version, rouvre-la depuis le plugin StemHub dans FL Studio.
            </p>
        </section>
    );
}
