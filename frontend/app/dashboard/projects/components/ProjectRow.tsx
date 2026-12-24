import { ProjectPrint } from "@/components/ProjectPrint";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { StepGrid } from "@/components/ui/StepGrid";
import { toLevels } from "@/lib/activity";
import { categoryLabel } from "@/lib/categories";
import { plural } from "@/lib/format";
import { formatDate } from "@/lib/time";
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
            className="group relative flex items-center gap-6 px-5 py-4 transition-colors duration-150 hover:bg-foreground/[0.03]"
        >
            <ProjectPrint id={project.id} />
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {/* Lime under the pointer at night only: by day nothing changes */}
                    <span className="truncate text-lg font-bold transition-colors duration-150 dark:group-hover:text-accent">
                        {project.name}
                    </span>
                    <Badge tone={project.is_public ? "inverse" : "neutral"}>{project.is_public ? "Public" : "Privé"}</Badge>
                    {shared && <Badge tone="inverse">Partagé</Badge>}
                </div>
                {project.description && <p className="mt-1 truncate text-foreground-muted">{project.description}</p>}
                <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm text-foreground-muted tabular-nums">
                    <span>Créé le {formatDate(project.created_at)}</span>
                    {versions !== undefined && <span>{plural(versions, "version")}</span>}
                    <span>{categoryLabel(project.category)}</span>
                </p>
            </div>
            <div className="hidden w-44 shrink-0 flex-col gap-1.5 md:flex">
                <StepGrid
                    shape="bar"
                    steps={recentSaves ? toLevels(recentSaves) : new Array<number>(METER_DAYS).fill(0)}
                    label={`${plural(saves, "sauvegarde")} en ${METER_DAYS} jours`}
                />
                <span className="caps-label text-foreground-muted">{recentSaves ? `${plural(saves, "sauvegarde")} · ${METER_DAYS} jours` : " "}</span>
            </div>
        </Link>
    );
}
