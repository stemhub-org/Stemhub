"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ToastProvider";
import { ErrorState } from "@/components/ui/ErrorState";
import { apiFetch, errorMessage } from "@/lib/api";
import type { ProjectRole } from "@/lib/pullRequestPermissions";
import { queryKeys, useBranchesDiffHistory } from "@/lib/queries";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { ProjectSummaryResponse, VersionDiffHistoryEntry } from "@/types/project";
import { BranchPicker } from "./BranchPicker";
import { ChangeRows } from "./ChangeRows";
import { ProjectAudioPlayer } from "./ProjectAudioPlayer";
import { VariationsPanel } from "./VariationsPanel";

const SHOWN_CHANGES = 8;
const SHOWN_VERSIONS = 5;

const Loading = () => <div aria-hidden="true" className="mt-3 h-40 bg-foreground/[0.04]" />;

/** What the newest version changed in the mixer, compared with the one before. */
function LatestChanges({ entries, historyHref }: { entries: VersionDiffHistoryEntry[]; historyHref: string }) {
    const [latest] = entries;
    if (!latest || latest.status === "initial") return null;
    const position = entries.findIndex((entry) => entry.version.id === latest.compared_to_version_id);
    const before = position === -1 ? "la version d’avant" : `V${entries.length - position}`;
    const hidden = latest.changes.length - SHOWN_CHANGES;

    return (
        <section aria-labelledby="latest-changes">
            <h2 id="latest-changes" className="project-subtitle">
                Ce qui a changé depuis {before}
            </h2>
            {latest.changes.length > 0 ? (
                <ChangeRows changes={latest.changes.slice(0, SHOWN_CHANGES)} />
            ) : (
                <p className="mt-3 text-sm text-foreground-muted">
                    {latest.status === "unsupported"
                        ? "Impossible de comparer le mixeur de ces deux versions."
                        : "Le mixeur est le même. Les changements sont ailleurs dans le projet."}
                </p>
            )}
            {hidden > 0 && (
                <Link href={`${historyHref}&version_id=${latest.version.id}`} className="project-more mt-3 inline-block">
                    Voir {hidden} {hidden === 1 ? "autre changement" : "autres changements"}
                </Link>
            )}
        </section>
    );
}

function VersionRows({ entries, historyHref }: { entries: VersionDiffHistoryEntry[]; historyHref: string }) {
    if (entries.length === 0) {
        return (
            <p className="mt-3 text-sm text-foreground-muted">
                Pas encore de version. Enregistre dans FL Studio avec l’app StemHub ouverte : la première apparaît ici.
            </p>
        );
    }
    return (
        <ul className="song-versions">
            {entries.slice(0, SHOWN_VERSIONS).map(({ version }, index) => (
                <li key={version.id}>
                    <Link href={`${historyHref}&version_id=${version.id}`}>
                        <span className="version-label">V{entries.length - index}</span>
                        <span className="min-w-0 flex-1">
                            <strong className="block truncate">{version.message || "Sans message"}</strong>
                            <span className="text-xs text-foreground-muted">
                                {version.author?.username ?? "Quelqu’un"} ·{" "}
                                <time dateTime={version.created_at} title={formatDateTime(version.created_at)}>
                                    {formatTimeAgo(version.created_at)}
                                </time>
                            </span>
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

interface SongTabProps {
    summary: ProjectSummaryResponse;
    branchId: string;
    role: ProjectRole;
    onBranchChange: (branchId: string | null) => void;
}

/** The project's first tab: listen, see what changed, then the versions and the variations. */
export function SongTab({ summary, branchId, role, onBranchChange }: SongTabProps) {
    const toast = useToast();
    const queryClient = useQueryClient();
    const { project, branches } = summary;
    const [history] = useBranchesDiffHistory(branchId ? [branchId] : []);
    const entries = history?.data ?? [];
    const historyHref = `/projects/history?id=${project.id}&branch_id=${branchId}`;
    const canEdit = role === "owner" || role === "Admin" || role === "Editor";
    const refreshProject = () => queryClient.invalidateQueries({ queryKey: queryKeys.project(project.id) });

    const deleteBranch = async (deletedId: string) => {
        try {
            await apiFetch(`/branches/${deletedId}`, { method: "DELETE" });
            if (deletedId === branchId) onBranchChange(null);
            await refreshProject();
        } catch (error) {
            toast.error(errorMessage(error, "Impossible de supprimer la variante."));
        }
    };
    const createBranch = async (name: string) => {
        try {
            const created = await apiFetch<{ id: string }>(`/projects/${project.id}/branches/`, {
                method: "POST",
                body: JSON.stringify({ name }),
            });
            onBranchChange(created.id);
            void refreshProject();
        } catch (error) {
            toast.error(errorMessage(error, "Impossible de créer la variante."));
            throw error;
        }
    };

    return (
        <>
            <ProjectAudioPlayer
                projectId={project.id}
                projectName={project.name}
                hasPreview={summary.has_preview}
                onUploaded={canEdit ? () => void refreshProject() : undefined}
            />
            <div className="song-columns">
                <div className="flex min-w-0 flex-col gap-10">
                    {history?.isError ? (
                        <ErrorState title="Impossible de charger les versions" error={history.error} onRetry={() => void history.refetch()} />
                    ) : (
                        <>
                            <LatestChanges entries={entries} historyHref={historyHref} />
                            <section aria-labelledby="versions">
                                <div className="flex flex-wrap items-center gap-3">
                                    <h2 id="versions" className="project-subtitle">
                                        Versions
                                    </h2>
                                    <BranchPicker
                                        branches={branches}
                                        selectedBranchId={branchId}
                                        onBranchChange={onBranchChange}
                                        isOwner={role === "owner"}
                                        onDelete={(id) => void deleteBranch(id)}
                                        onCreate={role === "owner" ? createBranch : undefined}
                                    />
                                    <Link href={historyHref} className="project-more ml-auto">
                                        Tout voir
                                    </Link>
                                </div>
                                {history?.isPending ? <Loading /> : <VersionRows entries={entries} historyHref={historyHref} />}
                            </section>
                        </>
                    )}
                </div>
                <VariationsPanel projectId={project.id} branches={branches} role={role} />
            </div>
        </>
    );
}
