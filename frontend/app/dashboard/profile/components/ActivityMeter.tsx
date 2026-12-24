import { plural } from "@/lib/format";
import { weeklyTotals } from "@/lib/activity";
import { useProjectsActivity } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/project";

export const METER_WEEKS = 20;
// one request per project, so only the most recent ones
const MAX_PROJECTS = 12;
const MIN_BAR = 8;
export function ActivityMeter({ projects }: { projects: Project[] }) {
    const recent = [...projects].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, MAX_PROJECTS);
    const queries = useProjectsActivity(recent.map((project) => project.id));
    const loading = queries.some((query) => query.isPending);
    const weeks = weeklyTotals(
        queries.flatMap((query) => (query.data ? [query.data.daily_activity] : [])),
        METER_WEEKS,
    );
    const total = weeks.reduce((sum, count) => sum + count, 0);
    const shown = weeks;
    const busiest = Math.max(0, ...shown);

    return (
        <div
            role="img"
            aria-label={
                loading
                    ? "Chargement de l’activité"
                    : total > 0
                      ? `${plural(total, "version enregistrée", "versions enregistrées")} en ${METER_WEEKS} semaines`
                      : "Pas encore de version"
            }
            className="flex h-8 w-3/4 items-end gap-1"
        >
            {shown.map((count, week) => (
                <span
                    key={week}
                    className={cn("flex-1 transition-[height] duration-300", count && !loading ? "bg-accent" : "bg-foreground/10")}
                    // an empty week keeps a short stub, so the meter reads as a meter
                    style={{ height: count && busiest ? `${Math.max(MIN_BAR, (count / busiest) * 100)}%` : "3px" }}
                />
            ))}
        </div>
    );
}
