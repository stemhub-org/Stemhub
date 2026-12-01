import type { DailyActivity } from "@/types/project";

/** Counts to StepGrid levels (0 to 3), relative to the busiest step. */
export function toLevels(counts: number[]): number[] {
    const max = Math.max(0, ...counts);
    if (max === 0) return counts.map(() => 0);
    return counts.map((count) => (count === 0 ? 0 : Math.ceil((count / max) * 3)));
}

/** Adds up several projects' daily activity (same days, oldest first) and groups it by week. */
export function weeklyTotals(series: DailyActivity[][], weeks: number): number[] {
    const days = weeks * 7;
    const totals = new Array<number>(days).fill(0);
    for (const daily of series) {
        // align on the most recent day, whatever the length
        daily.slice(-days).forEach((day, index, recent) => {
            totals[days - recent.length + index] += day.count;
        });
    }
    return Array.from({ length: weeks }, (_, week) =>
        totals.slice(week * 7, week * 7 + 7).reduce((sum, count) => sum + count, 0)
    );
}
