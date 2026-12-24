"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { MAIN_BRANCH } from "@/lib/branchName";
import type { ProjectRole } from "@/lib/pullRequestPermissions";
import { usePullRequests } from "@/lib/queries";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { Branch } from "@/types/project";
import type { PullRequest } from "@/types/pullRequest";
import { ProposalActions } from "./ProposalActions";

function ProposedVariation({ projectId, pullRequest, role }: { projectId: string; pullRequest: PullRequest; role: ProjectRole }) {
    const author = pullRequest.author?.username ?? "Quelqu’un";
    return (
        <li className="variation-card">
            <div className="flex items-center gap-3">
                <Avatar alt="" name={author} className="size-8 rounded-full" />
                <div className="min-w-0">
                    <h3 className="truncate text-base" title={pullRequest.title}>
                        {pullRequest.title}
                    </h3>
                    <p className="text-xs text-foreground-muted">
                        {author} · <time dateTime={pullRequest.created_at} title={formatDateTime(pullRequest.created_at)}>{formatTimeAgo(pullRequest.created_at)}</time>
                    </p>
                </div>
            </div>
            {pullRequest.description && <p className="line-clamp-3 text-[13px]">{pullRequest.description}</p>}
            <ProposalActions projectId={projectId} pullRequest={pullRequest} role={role}>
                <Link href={`/projects/pull-requests?id=${projectId}&pr=${pullRequest.id}`} className={buttonClasses("secondary")}>
                    Comparer
                </Link>
            </ProposalActions>
        </li>
    );
}

/** The other takes on the song: the ones proposed for the mix original first, then the ones still being tried. */
export function VariationsPanel({ projectId, branches, role }: { projectId: string; branches: Branch[]; role: ProjectRole }) {
    const { data: pullRequests } = usePullRequests(projectId);
    const open = (pullRequests ?? []).filter((pullRequest) => pullRequest.status === "OPEN");
    const trying = branches.filter(
        (branch) => !branch.is_deleted && branch.name !== MAIN_BRANCH && !open.some((pullRequest) => pullRequest.source_branch_id === branch.id),
    );

    return (
        <section aria-labelledby="variations">
            <h2 id="variations" className="project-subtitle">
                Variantes
            </h2>
            {open.length + trying.length === 0 && (
                <p className="mt-3 text-sm text-foreground-muted">
                    Pas encore de variante. Crée-en une pour tester une idée sans toucher au mix original.
                </p>
            )}
            <ul className="mt-3 flex flex-col gap-3">
                {open.map((pullRequest) => (
                    <ProposedVariation key={pullRequest.id} projectId={projectId} pullRequest={pullRequest} role={role} />
                ))}
                {trying.map((branch) => (
                    <li key={branch.id} className="variation-card">
                        <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <h3 className="truncate text-base" title={branch.name}>
                                    {branch.name}
                                </h3>
                                <p className="text-xs text-foreground-muted">
                                    Créée <time dateTime={branch.created_at}>{formatRelative(branch.created_at)}</time>
                                </p>
                            </div>
                            <Link href={`/projects/history?id=${projectId}&branch_id=${branch.id}`} className={buttonClasses("secondary", "sm")}>
                                Voir
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}

// "Créée il y a 3 j", but "Créée le 09/03/2026"
function formatRelative(date: string): string {
    const text = formatTimeAgo(date);
    return /^\d/.test(text) ? `le ${text}` : text;
}
