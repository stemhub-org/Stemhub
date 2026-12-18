"use client";

import { StatGrid } from "@/components/ui/StatGrid";
import { cn } from "@/lib/utils";
import type { DailyActivity } from "@/types/project";

interface ContributionActivityProps {
    dailyActivity: DailyActivity[];
    totalVersions: number;
    totalContributors: number;
    /** project creation date: the graph starts there */
    since?: string;
}

const MIN_WEEKS = 12;
const MAX_WEEKS = 26;
// Lime in both themes, like GitHub keeps its green
const LEVELS = ["bg-foreground/[0.07]", "bg-lime/30", "bg-lime/55", "bg-lime/80", "bg-lime"] as const;
const WEEKDAY_LABELS: Record<number, string> = { 1: "Mon", 5: "Fri" };

type Day = { date: Date; count: number; level: number };

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const monthOf = (date: Date) => date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
const dayOf = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function weeksSince(since: string | undefined, now = new Date()): number {
    if (!since) return MAX_WEEKS;
    const weeks = Math.ceil((now.getTime() - new Date(since).getTime()) / (7 * 24 * 3600 * 1000)) + 1;
    return Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, weeks));
}

/** Days in columns of weeks (Sunday on top), like GitHub's contribution graph. */
export function contributionWeeks(dailyActivity: DailyActivity[], weeks = MAX_WEEKS): (Day | null)[][] {
    const days = dailyActivity.slice(-weeks * 7);
    const max = Math.max(0, ...days.map((day) => day.count));
    const level = (count: number) => (count === 0 || max === 0 ? 0 : Math.ceil((count / max) * 4));
    // empty cells before the first day, so each row is always the same weekday
    const offset = days.length ? asDate(days[0].date).getUTCDay() : 0;
    const cells: (Day | null)[] = [
        ...new Array<null>(offset).fill(null),
        ...days.map((day) => ({ date: asDate(day.date), count: day.count, level: level(day.count) })),
    ];
    return Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** A month name above the week it starts in. Like GitHub, a cut-off first month gets no label. */
export function monthLabelsOf(columns: (Day | null)[][]): string[] {
    const firstDays = columns.map((week) => week.find(Boolean) ?? null);
    const starts = firstDays.map((day, index) => {
        const previous = firstDays[index - 1];
        return day !== null && (!previous || monthOf(previous.date) !== monthOf(day.date));
    });
    const secondStart = starts.indexOf(true, 1);
    return firstDays.map((day, index) => {
        if (!day || !starts[index]) return "";
        if (index === 0 && secondStart !== -1 && secondStart < 3) return "";
        return monthOf(day.date);
    });
}

export function ContributionActivity({ dailyActivity, totalVersions, totalContributors, since }: ContributionActivityProps) {
    const weeks = weeksSince(since);
    const columns = contributionWeeks(dailyActivity, weeks);
    const recentTotal = dailyActivity.slice(-weeks * 7).reduce((sum, day) => sum + day.count, 0);
    const monthLabels = monthLabelsOf(columns);

    return (
        <section aria-labelledby="contribution-activity" className="flex flex-col gap-4 border border-line p-5 lg:p-7">
            <h2 id="contribution-activity" className="caps-label text-foreground-muted">
                Contribution activity · {weeks} weeks
            </h2>

            <div
                role="img"
                aria-label={`${recentTotal} versions saved over the last ${weeks} weeks`}
                className="grid gap-[3px] text-[10px] text-foreground-muted"
                style={{ gridTemplateColumns: `1.75rem repeat(${columns.length}, minmax(0, 1fr))` }}
            >
                <span />
                {monthLabels.map((label, index) => (
                    <span key={index} aria-hidden="true" className="h-3 overflow-visible whitespace-nowrap leading-none">
                        {label}
                    </span>
                ))}
                {Array.from({ length: 7 }, (_, weekday) => (
                    <div key={weekday} className="contents">
                        {/* no height, so the labels don't stretch the rows */}
                        <span aria-hidden="true" className="h-0 self-center overflow-visible leading-[0]">
                            {WEEKDAY_LABELS[weekday] ?? ""}
                        </span>
                        {columns.map((week, index) => {
                            const day = week[weekday];
                            return (
                                <span
                                    key={index}
                                    aria-hidden="true"
                                    title={day ? `${day.count} ${day.count === 1 ? "version" : "versions"} on ${dayOf(day.date)}` : undefined}
                                    className={cn("aspect-square", day ? LEVELS[day.level] : "invisible")}
                                />
                            );
                        })}
                    </div>
                ))}
            </div>

            <div aria-hidden="true" className="flex items-center justify-end gap-1 text-[10px] text-foreground-muted">
                <span className="mr-1">Less</span>
                {LEVELS.map((level) => (
                    <span key={level} className={cn("size-2.5", level)} />
                ))}
                <span className="ml-1">More</span>
            </div>

            <StatGrid
                variant="display"
                minCellWidth="7rem"
                stats={[
                    { label: "Versions", value: totalVersions },
                    { label: "Contributors", value: totalContributors },
                ]}
            />
        </section>
    );
}
