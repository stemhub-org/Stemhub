import { ProjectPrint } from "@/components/ProjectPrint";
import type { ReactNode } from "react";

interface ProjectPageHeaderProps {
    projectId?: string;
    ownerUsername: string;
    projectName: string;
    branchName: string;
    description: string;
    /** all the versions of the project, undefined while loading */
    versionCount?: number;
    /** the tab's own action on the right, e.g. Upload preview on the Project tab */
    action?: ReactNode;
}

export function ProjectPageHeader({
    projectId,
    ownerUsername,
    projectName,
    branchName,
    description,
    versionCount,
    action,
}: ProjectPageHeaderProps) {
    return (
        <header className="flex flex-wrap items-center gap-6">
            {projectId && <ProjectPrint className="header-print" id={projectId} />}
            <div className="min-w-0 flex-1">
                <p className="caps-label text-foreground-muted">
                    {ownerUsername} · {branchName}
                </p>
                <h1 className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-display text-title font-extrabold lining-nums uppercase">
                    <span className="break-words">{projectName}</span>
                    {/* a label stuck on the title, like on a studio tape */}
                    {versionCount !== undefined && (
                        <span className="inline-block version-total bg-background-secondary px-2 py-1 font-sans text-xs font-extrabold tracking-[0.12em] text-foreground-muted">
                            {versionCount === 1 ? "1 version" : `${versionCount} versions`}
                        </span>
                    )}
                </h1>
                {description && <p className="mt-3 max-w-2xl text-foreground-muted">{description}</p>}
            </div>
            {action}
        </header>
    );
}

/** The header's frame while the project loads: owner line, title and description, at their real heights. */
export function ProjectPageHeaderSkeleton() {
    return (
        <div aria-hidden="true">
            <p className="caps-label">
                <span className="inline-block w-40 bg-foreground/[0.06]">{"\u00a0"}</span>
            </p>
            <div className="mt-3 h-[0.95em] w-2/3 max-w-xl bg-foreground/[0.06] text-title" />
            <p className="mt-3">
                <span className="inline-block w-80 max-w-full bg-foreground/[0.04]">{"\u00a0"}</span>
            </p>
        </div>
    );
}
