"use client";

import { useState } from "react";
import { weeklyTotals } from "@/lib/activity";
import { plural } from "@/lib/format";
import { useProjectsActivity } from "@/lib/queries";
import type { Project } from "@/types/project";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { month: "short", day: "numeric", timeZone: "UTC" });

const WEEKS = 26;
// one request per project, so only the most recent ones
const MAX_PROJECTS = 12;

export function StudioActivity({ projects }: { projects: Project[] }) {
    const recent = [...projects].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, MAX_PROJECTS);
    const queries = useProjectsActivity(recent.map((project) => project.id));
    const loading = queries.some((query) => query.isPending);
    const series = queries.flatMap((query) => (query.data?.daily_activity ? [query.data.daily_activity] : []));
    const [weekly, setWeekly] = useState(false);
    const period = weekly ? "26 semaines" : "7 jours";
    const days = Array.from({ length: 7 }, (_, i) => series.reduce((sum, s) => sum + (s.at(i - 7)?.count ?? 0), 0));
    const counts = weekly ? weeklyTotals(series, WEEKS) : days;
    const peak = Math.max(1, ...counts);
    const total = counts.reduce((sum, count) => sum + count, 0);

    const [active, setActive] = useState<number | null>(null);
    const latest = series.find((row) => row.length)?.at(-1)?.date;
    const end = latest ? Date.parse(latest) : NaN;
    const dateAt = (offset: number) => dateFormat.format(end - offset * 86400000);
    const points = counts.map((count, i) => {
        const offset = (counts.length - i - 1) * (weekly ? 7 : 1);
        const label = !Number.isFinite(end)
            ? (weekly ? "Semaine " : "Jour ") + (i + 1)
            : weekly
              ? dateAt(offset + 6) + " – " + dateAt(offset)
              : dateAt(offset);
        const projects = series.filter((row) =>
            row.slice(-(offset + (weekly ? 7 : 1)), offset ? -offset : undefined).some((day) => day.count > 0),
        ).length;
        const detail =
            plural(count, "version") + (projects ? " · " + plural(projects, "projet") : "");
        return { label, detail, count };
    });
    const selected = active === null ? undefined : points[active];

    let summary = `${plural(total, "version")} en ${period}`;
    if (loading) summary = "Chargement de ton activité…";
    else if (queries.some((query) => query.isError)) summary = "Les données d’activité sont incomplètes.";
    else if (total === 0) summary = "Aucune version enregistrée sur cette période.";

    return (
        <section aria-labelledby="studio-activity" className="flex flex-col gap-4 border border-line p-5">
            <div className="flex items-center justify-between gap-2">
                <h2 id="studio-activity" className="caps-label text-foreground-muted">
                    Activité du studio
                </h2>
                <select
                    aria-label="Période"
                    className="p-1 text-xs text-foreground-muted"
                    value={period}
                    onChange={(e) => {
                        setActive(null);
                        setWeekly(e.target.value === "26 semaines");
                    }}
                >
                    <option>7 jours</option>
                    <option>26 semaines</option>
                </select>
            </div>
            <div
                className="week-chart"
                role="group"
                aria-label={plural(total, "version enregistrée", "versions enregistrées") + " en " + period}
                onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") setActive(null);
                }}
                onBlur={() => setActive(null)}
                onKeyDown={(event) => {
                    if (event.key === "Escape") setActive(null);
                }}
            >
                {points.map(({ label, detail, count }, i) => (
                    <button
                        type="button"
                        key={period + i}
                        aria-label={label + ", " + detail}
                        disabled={loading}
                        data-active={active === i}
                        onPointerEnter={() => setActive(i)}
                        onFocus={() => setActive(i)}
                        onClick={() => setActive(i)}
                    >
                        <span data-empty={!count} style={{ height: Math.max(4, (count / peak) * 100) + "%" }} />
                    </button>
                ))}
            </div>
            {selected ? (
                <div role="tooltip" className="activity-tip">
                    <strong>{selected.label}</strong>
                    {selected.detail}
                </div>
            ) : (
                <p className="text-sm text-foreground-muted">{summary}</p>
            )}
            {projects.length > MAX_PROJECTS && <p className="text-xs text-foreground-muted">Sur tes {MAX_PROJECTS} projets les plus récents.</p>}
        </section>
    );
}
