"use client";

import Link from "next/link";
import { initialsOf } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { DirectionLink } from "@/components/ui/DirectionLink";
import type { VersionWithAuthor } from "@/types/project";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import { branchDisplayName } from "@/lib/branchName";

interface RecentVersionsProps {
    versions: VersionWithAuthor[];
    projectId?: string | null;
    branchId?: string | null;
}

export function RecentVersions({ versions, projectId, branchId }: RecentVersionsProps) {
    const historyHref = projectId ? `/projects/history?id=${projectId}${branchId ? `&branch_id=${branchId}` : ""}` : "/projects/history";

    return (
        <section aria-labelledby="recent-versions" className="border border-line">
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
                <h2 id="recent-versions" className="text-lg font-bold">
                    Recent versions
                </h2>
                <DirectionLink href={historyHref}>See history</DirectionLink>
            </div>
            {versions.length === 0 ? (
                <p className="px-5 py-8 text-sm text-foreground-muted">No versions yet.</p>
            ) : (
                <ul role="list">
                    {versions.map((version, index) => {
                        const authorName = version.author?.username || "Unknown";
                        return (
                            <li key={version.id} className="flex gap-4 border-b border-line px-5 py-3.5 last:border-b-0">
                                <span
                                    aria-hidden="true"
                                    className="flex size-8 rounded-full shrink-0 items-center justify-center bg-foreground text-[10px] font-extrabold text-background"
                                >
                                    {initialsOf(authorName)}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {projectId ? (
                                            <Link className="font-semibold hover:underline" href={historyHref + "&version_id=" + version.id}>
                                                {version.message || "No message"}
                                            </Link>
                                        ) : (
                                            <span className="font-semibold">{version.message || "No message"}</span>
                                        )}
                                        {index === 0 && <Badge tone="accent">Latest</Badge>}
                                    </div>
                                    <p className="mt-0.5 flex flex-wrap gap-x-2 text-sm text-foreground-muted">
                                        <span>{authorName}</span>
                                        <span>· {branchDisplayName(version.branch_name)}</span>
                                        <time dateTime={version.created_at} title={formatDateTime(version.created_at)}>
                                            · {formatTimeAgo(version.created_at)}
                                        </time>
                                    </p>
                                    {(version.source_daw || version.source_project_filename) && (
                                        <p className="mt-1.5 flex flex-wrap items-center gap-2">
                                            {version.source_daw && <Badge tone="inverse">{version.source_daw}</Badge>}
                                            {version.source_project_filename && (
                                                <span className="truncate text-sm text-foreground-muted">{version.source_project_filename}</span>
                                            )}
                                        </p>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
