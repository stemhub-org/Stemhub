import { StepGrid } from "@/components/ui/StepGrid";
import { plural } from "@/lib/format";
import { toLevels } from "@/lib/activity";
import type { DailySignup } from "@/types/admin";

function dayLabel(date: string): string {
    // the API sends plain days: read them at noon so no timezone moves them to the day before
    return new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { month: "short", day: "numeric" });
}

/** One step per day, oldest on the left, lit by how many accounts were created that day. */
export function SignupsActivity({ days }: { days: DailySignup[] }) {
    const counts = days.map((day) => day.count);
    const total = counts.reduce((sum, count) => sum + count, 0);
    const label = `${plural(total, "inscription")} en ${days.length} jours`;

    return (
        <section aria-labelledby="signups" className="flex flex-col gap-4 border border-line p-5 lg:p-7">
            <div className="flex items-baseline justify-between gap-4">
                <h2 id="signups" className="caps-label text-foreground-muted">
                    Inscriptions · {days.length} jours
                </h2>
                <p className="caps-label tabular-nums">{total} de plus</p>
            </div>
            <StepGrid steps={toLevels(counts)} label={label} />
            {days.length > 0 && (
                <p className="flex justify-between caps-label text-foreground-muted">
                    <span>{dayLabel(days[0].date)}</span>
                    <span>Aujourd’hui</span>
                </p>
            )}
            {total === 0 && <p className="text-sm text-foreground-muted">Aucune inscription en {days.length} jours.</p>}
        </section>
    );
}
