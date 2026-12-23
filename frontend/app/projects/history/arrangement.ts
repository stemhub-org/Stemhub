export type Zoom = "days" | "weeks";

export interface LaneInput {
    id: string;
    /** when the branch was created, if known */
    createdAt?: string;
    /** saved times of the branch's versions, in any order */
    versions: { id: string; createdAt: string }[];
}

export interface Column {
    key: string;
    label: string;
    x: number;
    width: number;
    /** a run of empty days or weeks squeezed into one narrow column */
    gap?: boolean;
    today?: boolean;
}

export interface Arrangement {
    columns: Column[];
    width: number;
    /** left edge and width of each clip, by version id */
    clips: Record<string, { x: number; width: number }>;
    /** where each branch starts, by lane id */
    starts: Record<string, number>;
}

const SLOT = { days: 64, weeks: 36 } as const;
// a weeks column must still fit its "16/11" label
const MIN_SLOTS = { days: 1, weeks: 2 } as const;
// shorter runs of empty days stay on the timeline, longer ones are squeezed
const COLLAPSE_AFTER = { days: 3, weeks: 2 } as const;
const GAP_WIDTH = 80;
const CLIP_GUTTER = 4;
const BARS = 7;
const BAR_HEIGHT = 16;

/** Local midnight of the day, or of the Monday of the week, a date falls in. */
export function bucketOf(date: Date, zoom: Zoom): Date {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (zoom === "weeks") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
}

const keyOf = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const monthOf = (date: Date) => date.toLocaleDateString("fr-FR", { month: "2-digit" });

/**
 * Lays the versions out like clips in a DAW arrangement: one column per day (or week), as wide as
 * the busiest branch needs that day, so clips saved the same day sit side by side instead of overlapping.
 */
export function layoutArrangement(lanes: LaneInput[], zoom: Zoom, now = new Date()): Arrangement {
    const slot = SLOT[zoom];
    const step = zoom === "days" ? 1 : 7;
    const dates = lanes.flatMap((lane) => [
        ...lane.versions.map((version) => new Date(version.createdAt)),
        ...(lane.createdAt ? [new Date(lane.createdAt)] : []),
    ]);
    const times = [now.getTime(), ...dates.map((date) => date.getTime())];
    const first = bucketOf(new Date(Math.min(...times)), zoom);
    // past today when a computer's clock was ahead
    const last = bucketOf(new Date(Math.max(...times)), zoom);
    const todayKey = keyOf(bucketOf(now, zoom));

    // versions of each lane, per bucket, oldest first
    const perBucket = new Map<string, Map<string, string[]>>();
    for (const lane of lanes) {
        const sorted = [...lane.versions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        for (const version of sorted) {
            const key = keyOf(bucketOf(new Date(version.createdAt), zoom));
            const lanesOfBucket = perBucket.get(key) ?? new Map<string, string[]>();
            lanesOfBucket.set(lane.id, [...(lanesOfBucket.get(lane.id) ?? []), version.id]);
            perBucket.set(key, lanesOfBucket);
        }
    }

    const buckets: Date[] = [];
    for (const day = new Date(first); day <= last; day.setDate(day.getDate() + step)) buckets.push(new Date(day));

    const columns: Column[] = [];
    const clips: Arrangement["clips"] = {};
    const columnOfBucket = new Map<string, number>();
    let x = 0;
    let previousMonth = "";

    for (let index = 0; index < buckets.length; index++) {
        const bucket = buckets[index];
        const lanesOfBucket = perBucket.get(keyOf(bucket));
        const today = keyOf(bucket) === todayKey;

        if (!lanesOfBucket && !today) {
            let end = index;
            while (end + 1 < buckets.length && keyOf(buckets[end + 1]) !== todayKey && !perBucket.has(keyOf(buckets[end + 1]))) end++;
            const run = end - index + 1;
            if (run >= COLLAPSE_AFTER[zoom]) {
                for (let skipped = index; skipped <= end; skipped++) columnOfBucket.set(keyOf(buckets[skipped]), columns.length);
                columns.push({ key: keyOf(bucket), label: zoom === "days" ? `${run} j` : `${run} sem.`, x, width: GAP_WIDTH, gap: true });
                x += GAP_WIDTH;
                previousMonth = "";
                index = end;
                continue;
            }
        }

        const busiest = Math.max(0, ...[...(lanesOfBucket?.values() ?? [])].map((ids) => ids.length));
        const width = Math.max(MIN_SLOTS[zoom], busiest) * slot;
        const month = monthOf(bucket);
        const day = String(bucket.getDate());
        let label = zoom === "weeks" || month !== previousMonth ? `${day.padStart(2, "0")}/${month}` : day;
        if (today) label = zoom === "days" ? "AUJ." : "CETTE SEM.";
        previousMonth = month;

        columnOfBucket.set(keyOf(bucket), columns.length);
        columns.push({ key: keyOf(bucket), label, x, width, today });
        lanesOfBucket?.forEach((ids) =>
            ids.forEach((id, position) => {
                clips[id] = { x: x + position * slot + CLIP_GUTTER / 2, width: slot - CLIP_GUTTER };
            }),
        );
        x += width;
    }

    const starts: Arrangement["starts"] = {};
    for (const lane of lanes) {
        if (!lane.createdAt) continue;
        const column = columns[columnOfBucket.get(keyOf(bucketOf(new Date(lane.createdAt), zoom))) ?? 0];
        starts[lane.id] = column.x;
    }

    return { columns, width: x, clips, starts };
}

/**
 * A tiny waveform, like a clip in a DAW. The shape is fixed per version (there is no audio per version
 * yet), but its height is real: the more the mixer changed, the taller the bars.
 */
export function clipBarsOf(seed: string, changes: number | null): number[] {
    // first version or no comparison: a neutral middle height
    const level = changes === null ? 0.65 : Math.min(1, 0.4 + (changes / 8) * 0.6);
    let hash = 0;
    for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
    return Array.from({ length: BARS }, (_, bar) => {
        const shape = 0.35 + Math.abs(Math.sin(hash + bar * 1.7)) * 0.65;
        return Math.max(3, Math.round(BAR_HEIGHT * level * shape));
    });
}
