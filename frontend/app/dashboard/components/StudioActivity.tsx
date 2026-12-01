"use client";

import { StepGrid } from "@/components/ui/StepGrid";
import { toLevels, weeklyTotals } from "@/lib/activity";
import { useProjectsActivity } from "@/lib/queries";
import type { Project } from "@/types/project";

const WEEKS = 26;
// one request per project, so only the most recent ones
const MAX_PROJECTS = 12;

export function StudioActivity({ projects }: { projects: Project[] }) {
    const recent = [...projects].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, MAX_PROJECTS);
    const queries = useProjectsActivity(recent.map((project) => project.id));
    const loading = queries.some((query) => query.isPending);
    const series = queries.flatMap((query) => (query.data ? [query.data.daily_activity] : []));
    const weeks = weeklyTotals(series, WEEKS);
    const total = weeks.reduce((sum, count) => sum + count, 0);

    let summary = `${total} ${total === 1 ? "version" : "versions"} saved this season`;
    if (loading) summary = "Loading your activity…";
    else if (total === 0) summary = "No versions saved yet. Save in FL Studio to fill this up.";

    return (
        <section aria-labelledby="studio-activity" className="flex flex-col gap-4 border border-line p-5">
            <h2 id="studio-activity" className="caps-label text-foreground-muted">
                Studio activity · {WEEKS} weeks
            </h2>
            <StepGrid steps={toLevels(weeks)} label={`${total} versions saved over the last ${WEEKS} weeks`} />
            <p className="text-sm text-foreground-muted">{summary}</p>
            {projects.length > MAX_PROJECTS && (
                <p className="text-xs text-foreground-muted">From your {MAX_PROJECTS} most recent projects.</p>
            )}
        </section>
    );
}
