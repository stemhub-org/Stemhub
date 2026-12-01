import { weeklyTotals } from "@/lib/activity";
import { useProjectsActivity } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/project";

export const METER_WEEKS = 20;
// one request per project, so only the most recent ones
const MAX_PROJECTS = 12;
const MIN_BAR = 8;
// shown while there is no save yet, so the title keeps its look; real saves replace it
const SAMPLE = [1, 2, 4, 6, 3, 2, 1, 5, 7, 8, 6, 3, 2, 4, 6, 7, 5, 3, 2, 4];

/**
 * A level meter of the producer's saves, one bar per week, oldest on the left. It underlines the
 * name on the profile, so the title moves with the work. With no save yet it shows a fixed shape.
 */
export function ActivityMeter({ projects }: { projects: Project[] }) {
    const recent = [...projects].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, MAX_PROJECTS);
    const queries = useProjectsActivity(recent.map((project) => project.id));
    const loading = queries.some((query) => query.isPending);
    const weeks = weeklyTotals(
        queries.flatMap((query) => (query.data ? [query.data.daily_activity] : [])),
        METER_WEEKS,
    );
    const total = weeks.reduce((sum, count) => sum + count, 0);
    const shown = total > 0 ? weeks : SAMPLE;
    const busiest = Math.max(0, ...shown);

    return (
        <div
            role="img"
            aria-label={
                loading
                    ? "Loading activity"
                    : total > 0
                      ? `${total} ${total === 1 ? "version" : "versions"} saved in the last ${METER_WEEKS} weeks`
                      : "No version saved yet"
            }
            className="flex h-8 w-3/4 items-end gap-1"
        >
            {shown.map((count, week) => (
                <span
                    key={week}
                    className={cn("flex-1 transition-[height] duration-300", count && !loading ? "bg-primary" : "bg-foreground/10")}
                    // an empty week keeps a short stub, so the meter reads as a meter
                    style={{ height: count && busiest ? `${Math.max(MIN_BAR, (count / busiest) * 100)}%` : "3px" }}
                />
            ))}
        </div>
    );
}
