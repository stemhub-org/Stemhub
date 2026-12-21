import { ProjectPrint } from "@/components/ProjectPrint";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { StepGrid } from "@/components/ui/StepGrid";
import { toLevels } from "@/lib/activity";
import { formatTimeAgo } from "@/lib/time";
import type { Project } from "@/types/project";

export const METER_DAYS = 16;

type ProjectRowProps = {
    project: Project;
    shared: boolean;
    /** saves per day over the last METER_DAYS days, undefined while loading */
    recentSaves: number[] | undefined;
    versions: number | undefined;
};

export function ProjectRow({ project, shared, recentSaves, versions }: ProjectRowProps) {
    const saves = recentSaves?.reduce((sum, count) => sum + count, 0) ?? 0;

    return (
        <Link
            href={`/projects?id=${project.id}`}
            className="group flex items-center gap-6 px-5 py-4 transition-colors duration-150 hover:bg-background-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
        >
            <ProjectPrint id={project.id} />
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {/* Lime under the pointer at night only: by day nothing changes */}
                    <span className="truncate text-lg font-bold transition-colors duration-150 dark:group-hover:text-accent">
                        {project.name}
                    </span>
                    <Badge tone={project.is_public ? "inverse" : "neutral"}>{project.is_public ? "Public" : "Private"}</Badge>
                    {shared && <Badge tone="inverse">Shared</Badge>}
                </div>
                {project.description && <p className="mt-1 truncate text-foreground-muted">{project.description}</p>}
                <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm text-foreground-muted tabular-nums">
                    <span>Created {formatTimeAgo(project.created_at)}</span>
                    {versions !== undefined && <span>{versions === 1 ? "1 version" : `${versions} versions`}</span>}
                    {project.category && <span>{project.category}</span>}
                </p>
            </div>
            <div className="hidden w-36 shrink-0 flex-col gap-1.5 md:flex">
                <StepGrid
                    shape="bar"
                    steps={recentSaves ? toLevels(recentSaves) : new Array<number>(METER_DAYS).fill(0)}
                    label={`${saves} versions saved in the last ${METER_DAYS} days`}
                />
                <span className="caps-label text-foreground-muted">{recentSaves ? `${saves} saves · ${METER_DAYS} days` : " "}</span>
            </div>
        </Link>
    );
}
