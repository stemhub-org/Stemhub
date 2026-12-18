"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { StatusLed } from "@/components/ui/StatusLed";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Branch, VersionDiffHistoryEntry } from "@/types/project";
import { projectTabHref } from "../../components/ProjectTabs";
import { clipBarsOf, layoutArrangement, type Zoom } from "../arrangement";
import { branchDisplayName } from "@/lib/branchName";

export interface HistoryVersion {
    entry: VersionDiffHistoryEntry;
    /** V1 is the first version saved on its branch */
    label: string;
}

export interface HistoryLane {
    branch: Branch;
    /** newest first, undefined while loading or after an error */
    versions?: HistoryVersion[];
    error?: unknown;
    onRetry: () => void;
    hasOpenPullRequest: boolean;
}

interface ArrangementViewProps {
    projectId: string;
    lanes: HistoryLane[];
    zoom: Zoom;
    selectedId: string | null;
    onSelect: (versionId: string) => void;
}

export function changeCountOf(entry: VersionDiffHistoryEntry): number | null {
    return entry.status === "compared" && entry.summary ? entry.summary.total_changes : null;
}

const clipLabelOf = ({ entry, label }: HistoryVersion, branchName: string) => {
    const changes = changeCountOf(entry);
    const saved = formatDateTime(entry.version.created_at);
    const what = changes === null ? "" : `, ${changes} mixer ${changes === 1 ? "change" : "changes"}`;
    return `${label} on ${branchName}, saved ${saved}${what}`;
};

export function ArrangementView({ projectId, lanes, zoom, selectedId, onSelect }: ArrangementViewProps) {
    const scrollerRef = useRef<HTMLDivElement>(null);
    const layout = layoutArrangement(
        lanes.map((lane) => ({
            id: lane.branch.id,
            createdAt: lane.branch.created_at,
            versions: (lane.versions ?? []).map(({ entry }) => ({ id: entry.version.id, createdAt: entry.version.created_at })),
        })),
        zoom,
    );

    // keep the selected clip in view, also when a zoom or a branch that just loaded moves it.
    // By hand, because scrollIntoView doesn't know the branch names cover the left edge.
    const selectedX = selectedId ? layout.clips[selectedId]?.x : undefined;
    const selectedWidth = selectedId ? layout.clips[selectedId]?.width : undefined;
    useEffect(() => {
        const scroller = scrollerRef.current;
        if (!scroller || selectedX === undefined || selectedWidth === undefined) return;
        const visible = scroller.clientWidth - (scroller.querySelector<HTMLElement>("[data-lane-head]")?.offsetWidth ?? 0);
        if (selectedX < scroller.scrollLeft || selectedX + selectedWidth > scroller.scrollLeft + visible) {
            scroller.scrollLeft = selectedX - visible / 2 + selectedWidth / 2;
        }
    }, [selectedX, selectedWidth]);

    const moveSelection = (event: KeyboardEvent, laneIndex: number, versionIndex: number) => {
        const lane = lanes[laneIndex].versions ?? [];
        let target: HistoryVersion | undefined;
        // versions are newest first, so "right" goes towards index 0
        if (event.key === "ArrowRight") target = lane[versionIndex - 1];
        if (event.key === "ArrowLeft") target = lane[versionIndex + 1];
        if (event.key === "Home") target = lane[lane.length - 1];
        if (event.key === "End") target = lane[0];
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            const time = new Date(lane[versionIndex].entry.version.created_at).getTime();
            const step = event.key === "ArrowUp" ? -1 : 1;
            for (let other = laneIndex + step; other >= 0 && other < lanes.length && !target; other += step) {
                const candidates = lanes[other].versions ?? [];
                target = [...candidates].sort(
                    (a, b) =>
                        Math.abs(new Date(a.entry.version.created_at).getTime() - time) -
                        Math.abs(new Date(b.entry.version.created_at).getTime() - time),
                )[0];
            }
        }
        if (!target) return;
        event.preventDefault();
        onSelect(target.entry.version.id);
        scrollerRef.current?.querySelector<HTMLElement>(`[data-version="${target.entry.version.id}"]`)?.focus();
    };

    // the selected clip takes Tab; without one, the newest clip does
    const tabStop = selectedId ?? lanes.find((lane) => lane.versions?.length)?.versions?.[0].entry.version.id;

    return (
        <div ref={scrollerRef} className="overflow-x-auto border border-line">
            <div
                role="group"
                aria-label="Arrangement"
                aria-describedby="arrangement-keys"
                className="min-w-full [--lane-head:9rem] sm:[--lane-head:13rem]"
                style={{ width: `calc(var(--lane-head) + ${layout.width}px)` }}
            >
                <p id="arrangement-keys" className="sr-only">
                    Arrow keys move between versions: left and right on a variation, up and down between variations.
                </p>

                <div aria-hidden="true" className="flex h-9 border-b border-line">
                    <div data-lane-head className="sticky left-0 z-10 flex w-(--lane-head) shrink-0 items-center border-r border-line bg-background px-4 caps-label text-foreground-muted">
                        Variations
                    </div>
                    <div className="relative" style={{ width: layout.width }}>
                        {layout.columns.map((column) => (
                            <span
                                key={column.key}
                                className={cn(
                                    "absolute inset-y-0 truncate border-l border-line px-1.5 pt-2 caps-label tabular-nums",
                                    column.today ? "text-foreground" : "text-foreground-muted",
                                    column.gap && "bg-foreground/[0.03]",
                                )}
                                style={{ left: column.x, width: column.width }}
                            >
                                {column.label}
                            </span>
                        ))}
                    </div>
                </div>

                {lanes.map((lane, laneIndex) => {
                    const versions = lane.versions ?? [];
                    const holdsSelection = versions.some(({ entry }) => entry.version.id === selectedId);
                    const firstClip = versions.length ? layout.clips[versions[versions.length - 1].entry.version.id] : undefined;
                    const start = layout.starts[lane.branch.id];

                    return (
                        <div key={lane.branch.id} className="flex h-20 border-b border-line last:border-b-0">
                            <div className="sticky left-0 z-10 flex w-(--lane-head) shrink-0 flex-col justify-center gap-1.5 border-r border-line bg-background px-4">
                                <span title={branchDisplayName(lane.branch.name)} className="truncate text-sm font-extrabold uppercase">
                                    {branchDisplayName(lane.branch.name)}
                                </span>
                                <LaneStatus lane={lane} active={holdsSelection} />
                                {lane.hasOpenPullRequest && (
                                    <Link
                                        href={projectTabHref(projectId, "pull-requests")}
                                        className="w-fit focus-visible:outline-2 focus-visible:outline-foreground"
                                    >
                                        <Badge tone="inverse" className="h-5">
                                            Proposed
                                        </Badge>
                                    </Link>
                                )}
                            </div>

                            <div className="relative" style={{ width: layout.width }}>
                                {layout.columns.map((column) => (
                                    <span
                                        key={column.key}
                                        aria-hidden="true"
                                        className={cn("absolute inset-y-0 border-l border-foreground/[0.06]", column.gap && "bg-foreground/[0.03]")}
                                        style={{ left: column.x, width: column.width }}
                                    />
                                ))}

                                {lane.versions === undefined && !lane.error && (
                                    <span aria-hidden="true" className="absolute inset-x-2 top-1/2 h-1 -translate-y-1/2 bg-foreground/[0.06] motion-safe:animate-pulse" />
                                )}

                                {/* the branch's life before its first version, from where it started */}
                                {start !== undefined && lane.versions && (
                                    <>
                                        <span
                                            aria-hidden="true"
                                            className="absolute top-3 bottom-3 border-l border-dashed border-foreground-muted"
                                            style={{ left: start }}
                                        />
                                        <span
                                            aria-hidden="true"
                                            className="absolute top-1/2 border-t border-dashed border-foreground-muted"
                                            style={{ left: start, width: Math.max(0, (firstClip?.x ?? layout.width) - start) }}
                                        />
                                    </>
                                )}

                                {versions.map((version, versionIndex) => {
                                    const { entry, label } = version;
                                    const id = entry.version.id;
                                    const place = layout.clips[id];
                                    const selected = id === selectedId;
                                    const changes = changeCountOf(entry);
                                    return (
                                        <button
                                            key={id}
                                            type="button"
                                            data-version={id}
                                            tabIndex={id === tabStop ? 0 : -1}
                                            aria-pressed={selected}
                                            aria-label={clipLabelOf(version, branchDisplayName(lane.branch.name))}
                                            title={entry.version.message || undefined}
                                            onClick={() => onSelect(id)}
                                            onKeyDown={(event) => moveSelection(event, laneIndex, versionIndex)}
                                            className={cn(
                                                "absolute top-3 bottom-3 flex flex-col justify-between overflow-hidden border p-1.5 text-left transition-colors duration-150",
                                                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
                                                selected
                                                    ? "border-foreground bg-primary text-primary-foreground dark:border-primary"
                                                    : "border-line bg-background-tertiary text-foreground hover:border-border-hover",
                                            )}
                                            style={{ left: place.x, width: place.width }}
                                        >
                                            <span className="text-[11px] font-extrabold leading-none tabular-nums">{label}</span>
                                            {zoom === "days" && <ClipBars seed={id} changes={changes} />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function LaneStatus({ lane, active }: { lane: HistoryLane; active: boolean }) {
    if (lane.error) {
        return (
            <span className="flex min-w-0 items-center gap-2">
                <StatusLed status="failed" label="Couldn't load" />
                <button
                    type="button"
                    onClick={lane.onRetry}
                    aria-label={`Load ${branchDisplayName(lane.branch.name)} again`}
                    className="grid size-6 shrink-0 place-items-center text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground"
                >
                    <RotateCw size={12} aria-hidden="true" />
                </button>
            </span>
        );
    }
    if (!lane.versions) return <StatusLed status="syncing" label="Loading" />;
    const count = lane.versions.length;
    return <StatusLed status={active ? "active" : "idle"} label={count === 1 ? "1 version" : `${count} versions`} />;
}

/** A tiny waveform, like a clip in a DAW: taller when the mixer changed more. */
function ClipBars({ seed, changes }: { seed: string; changes: number | null }) {
    return (
        <span aria-hidden="true" className="flex h-4 items-end gap-[3px]">
            {clipBarsOf(seed, changes).map((height, bar) => (
                <span key={bar} className="w-0.5 bg-current opacity-60" style={{ height }} />
            ))}
        </span>
    );
}
