import Link from "next/link";
import { ArrowRight, Flag } from "lucide-react";
import { initialsOf } from "@/components/ui/Avatar";
import { describeActivity } from "@/lib/activityText";
import type { Lane } from "@/lib/session";
import type { ActivityItem } from "@/types/activity";

const HOUR = 60 * 60 * 1000;

const clock = (date: Date) => date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Ruler marks: every 3 hours for a day, every 12 for a few days, then every day. */
function ticksOf(since: Date, now: Date): { at: number; label: string }[] {
    const span = now.getTime() - since.getTime();
    const step = span <= 24 * HOUR ? 3 : span <= 72 * HOUR ? 12 : 24;
    const first = new Date(since);
    first.setMinutes(0, 0, 0);
    first.setHours(Math.ceil((first.getHours() + 1) / step) * step);
    const ticks = [];
    for (let time = first.getTime(); time < now.getTime() - HOUR; time += step * HOUR) {
        const date = new Date(time);
        const label = step === 24 ? date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" }) : clock(date);
        ticks.push({ at: (time - since.getTime()) / span, label });
    }
    // leave room for "Left" at the start and "Now" at the end
    return ticks.filter((tick) => tick.at > 0.12 && tick.at < 0.88);
}

function Clip({ item }: { item: ActivityItem }) {
    if (item.type === "version_saved") {
        return (
            <span className="flex h-7 min-w-7 items-center justify-center bg-primary px-1 text-[11px] leading-none font-extrabold text-primary-foreground tabular-nums">
                {initialsOf(item.actor?.username ?? "?")}
            </span>
        );
    }
    if (item.type === "branch_created") return <span className="block h-11 border-l-2 border-foreground-muted" />;
    if (item.type === "pull_request_opened") {
        return (
            <span className="grid size-7 place-items-center border-[1.5px] border-foreground text-foreground dark:border-primary dark:text-accent">
                <Flag size={12} strokeWidth={2.5} />
            </span>
        );
    }
    return <span className="block size-7 bg-foreground-muted/40" />;
}

const legend = [
    { label: "Version saved", swatch: "h-2.5 w-3.5 bg-primary" },
    { label: "New branch", swatch: "h-3 w-0.5 bg-foreground-muted" },
    { label: "Proposal", swatch: "size-3 border-[1.5px] border-foreground dark:border-primary" },
    { label: "Brought into main", swatch: "h-2.5 w-3.5 bg-foreground-muted/40" },
];

interface SessionTimelineProps {
    lanes: Lane[] | undefined;
    projectNames: Map<string, string>;
    since: Date;
    now: Date;
}

/** What moved since the last visit, drawn like a DAW arrangement: one lane per project. */
export function SessionTimeline({ lanes, projectNames, since, now }: SessionTimelineProps) {
    const span = now.getTime() - since.getTime();
    const positionOf = (item: ActivityItem) => (new Date(item.occurred_at).getTime() - since.getTime()) / span;
    const latest = lanes?.flatMap((lane) => lane.items).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0];

    return (
        <section aria-labelledby="since-last-session" className="border border-line">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-5 py-4">
                <h2 id="since-last-session" className="caps-label text-foreground">
                    Since your last session
                </h2>
                <ul aria-label="Legend" className="flex flex-wrap gap-x-5 gap-y-2 lg:ml-auto">
                    {legend.map((entry) => (
                        <li key={entry.label} className="flex items-center gap-2 caps-label text-foreground-muted">
                            <span aria-hidden="true" className={entry.swatch} />
                            {entry.label}
                        </li>
                    ))}
                </ul>
            </div>

            {!lanes && <div aria-hidden="true" className="m-5 h-40 bg-foreground/[0.04]" />}
            {lanes?.length === 0 && (
                <p className="p-5 text-foreground-muted">Nothing moved since then. Save in FL Studio and it shows up here.</p>
            )}
            {lanes && lanes.length > 0 && (
                <div className="overflow-x-auto">
                    <div className="min-w-[44rem] [--lane-head:9rem] sm:[--lane-head:12.5rem]">
                        <div aria-hidden="true" className="flex h-8 border-b border-line">
                            <div className="w-(--lane-head) shrink-0 border-r border-line" />
                            <div className="relative flex-1">
                                <span className="absolute top-2 left-1.5 caps-label text-foreground-muted">Left · {clock(since)}</span>
                                {ticksOf(since, now).map((tick) => (
                                    <span
                                        key={tick.at}
                                        className="absolute inset-y-0 border-l border-line pt-2 pl-1.5 text-[10px] font-bold text-foreground-muted tabular-nums"
                                        style={{ left: `${tick.at * 100}%` }}
                                    >
                                        {tick.label}
                                    </span>
                                ))}
                                <span className="absolute top-2 right-1.5 caps-label text-foreground dark:text-accent">Now</span>
                            </div>
                        </div>
                        {lanes.map((lane) => {
                            const name = projectNames.get(lane.projectId) ?? "Project";
                            return (
                                <div key={lane.projectId} className="flex h-14 border-b border-line last:border-b-0">
                                    <Link
                                        href={`/projects?id=${lane.projectId}`}
                                        className="flex w-(--lane-head) shrink-0 flex-col justify-center gap-0.5 border-r border-line px-4 hover:bg-background-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                                    >
                                        <span title={name} className="truncate text-sm font-bold">
                                            {name}
                                        </span>
                                        <span className="text-xs text-foreground-muted">
                                            {lane.items.length} {lane.items.length === 1 ? "event" : "events"}
                                        </span>
                                    </Link>
                                    <ol aria-label={name} className="relative flex-1">
                                        {lane.items.map((item) => {
                                            const text = `${clock(new Date(item.occurred_at))} · ${describeActivity(item).title}`;
                                            return (
                                                <li
                                                    key={item.id}
                                                    title={text}
                                                    className="absolute top-1/2 -translate-y-1/2"
                                                    // the last clip stays inside the lane, right before "Now"
                                                    style={{ left: `min(${positionOf(item) * 100}%, calc(100% - 2.25rem))` }}
                                                >
                                                    <span aria-hidden="true" className="block">
                                                        <Clip item={item} />
                                                    </span>
                                                    <span className="sr-only">{text}</span>
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3.5">
                {latest && (
                    <p className="flex min-w-0 items-center gap-3 text-sm">
                        <span className="caps-label text-foreground-muted">Latest</span>
                        <span className="font-bold text-foreground-muted tabular-nums">{clock(new Date(latest.occurred_at))}</span>
                        <span className="truncate">{describeActivity(latest).title}</span>
                    </p>
                )}
                <Link
                    href="/dashboard/projects"
                    className="ml-auto flex items-center gap-1.5 caps-label text-foreground-muted transition-colors duration-150 hover:text-foreground dark:hover:text-accent"
                >
                    All projects
                    <ArrowRight size={12} aria-hidden="true" />
                </Link>
            </div>
        </section>
    );
}
