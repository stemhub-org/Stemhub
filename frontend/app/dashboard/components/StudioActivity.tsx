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
    else if (total === 0) summary = "No versions saved yet. Save one from the plugin to fill this up.";

    // a month name under the week it starts in; the last weeks leave room for "This week"
    const weekStartOf = (index: number) => {
        const start = new Date();
        start.setDate(start.getDate() - (WEEKS - 1 - index) * 7);
        return start;
    };
    const months = weeks.map((_, index) => {
        const month = weekStartOf(index).getMonth();
        // the first week only gets a name if the next month isn't right behind it
        const isNew = index === 0 ? weekStartOf(3).getMonth() === month : weekStartOf(index - 1).getMonth() !== month;
        return isNew ? weekStartOf(index).toLocaleDateString("en-US", { month: "short" }) : "";
    });

    return (
        <section aria-labelledby="studio-activity" className="flex flex-col gap-5 border border-line p-5 lg:p-7 xl:flex-row xl:items-center xl:gap-8">
            <h2 id="studio-activity" className="flex shrink-0 flex-col gap-1 caps-label text-foreground xl:w-36">
                Studio activity
                <span className="text-foreground-muted">{WEEKS} weeks</span>
            </h2>
            <div className="flex w-full max-w-[42rem] flex-col gap-2">
                <StepGrid steps={toLevels(weeks)} label={`${total} versions saved over the last ${WEEKS} weeks`} />
                <div aria-hidden="true" className="hidden gap-1 sm:grid" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>
                    {months.slice(0, WEEKS - 3).map((month, index) => (
                        <span key={index} className="caps-label whitespace-nowrap text-foreground-muted">
                            {month}
                        </span>
                    ))}
                    <span className="col-span-3 text-right caps-label whitespace-nowrap text-foreground dark:text-accent">This week</span>
                </div>
            </div>
            <div className="flex flex-col gap-2 xl:ml-auto xl:items-end">
                <p className="text-sm text-balance text-foreground-muted xl:text-right">{summary}</p>
                <div aria-hidden="true" className="flex items-center gap-1 caps-label text-foreground-muted">
                    Less
                    <StepGrid steps={[0, 1, 2, 3]} label="" className="mx-1 w-14" />
                    More
                </div>
                {projects.length > MAX_PROJECTS && (
                    <p className="text-xs text-foreground-muted">From your {MAX_PROJECTS} most recent projects.</p>
                )}
            </div>
        </section>
    );
}
