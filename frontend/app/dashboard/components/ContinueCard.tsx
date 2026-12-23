"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { DevicePanel } from "@/components/ui/DevicePanel";
import { DeviceScreen } from "@/components/ui/DeviceScreen";
import { StepGrid } from "@/components/ui/StepGrid";
import { toLevels } from "@/lib/activity";
import { useProjectActivity, useProjectSummary } from "@/lib/queries";
import { formatTimeAgo } from "@/lib/time";
import { formatPlayTime, usePreview } from "@/lib/usePreview";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/project";
import { branchDisplayName } from "@/lib/branchName";

const DAYS = 16;
const BARS = 64;

/** The last project opened, with its latest version and its preview, loaded only when played. */
export function ContinueCard({ project }: { project: Project }) {
    const summary = useProjectSummary(project.id, null).data?.summary;
    const { data: activity } = useProjectActivity(project.id);
    const [listening, setListening] = useState(false);
    const { url, peaks } = usePreview(listening ? project.id : null, BARS);
    const audioRef = useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);

    const counts = (activity?.daily_activity ?? []).slice(-DAYS).map((day) => day.count);
    const saves = counts.reduce((sum, count) => sum + count, 0);
    const latest = summary?.recent_versions[0];
    const progress = duration > 0 ? time / duration : 0;

    const toggle = () => {
        const audio = audioRef.current;
        if (!listening) setListening(true);
        else if (audio?.paused) audio.play().catch(console.error);
        else audio?.pause();
    };

    return (
        <DevicePanel label="Continue where you left off" serial={project.is_public ? "Public" : "Private"}>
            {url && (
                // autoPlay: the click that loaded the preview was already the play
                <audio
                    ref={audioRef}
                    src={url}
                    autoPlay
                    onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
                    onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onEnded={() => setPlaying(false)}
                />
            )}
            <DeviceScreen status={project.name} meta={url ? `${formatPlayTime(time)} / ${formatPlayTime(duration)}` : `${saves} ${saves === 1 ? "version" : "versions"} · ${DAYS} days`}>
                {peaks ? (
                    <div aria-hidden="true" className="flex h-12 items-center justify-between">
                        {peaks.map((peak, index) => (
                            <span
                                key={index}
                                className={cn("w-[2px]", index / BARS < progress ? "bg-foreground" : "bg-foreground/25")}
                                style={{ height: `${Math.max(6, peak * 100)}%` }}
                            />
                        ))}
                    </div>
                ) : (
                    <StepGrid
                        shape="bar"
                        steps={counts.length ? toLevels(counts) : new Array<number>(DAYS).fill(0)}
                        label={`${saves} versions saved in the last ${DAYS} days`}
                    />
                )}
            </DeviceScreen>
            {latest && (
                <p className="flex flex-col gap-0.5">
                    <span className="font-bold">
                        Last saved by {latest.author?.username ?? "someone"}, {formatTimeAgo(latest.created_at)}
                    </span>
                    <span className="text-sm text-foreground-muted">On {branchDisplayName(latest.branch_name)}</span>
                </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
                {summary?.has_preview && (
                    <Button square aria-label={playing ? "Pause the preview" : "Play the preview"} loading={listening && !url} onClick={toggle}>
                        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                    </Button>
                )}
                <Link href={`/projects?id=${project.id}`} className={buttonClasses("secondary", "sm")}>
                    Open project
                    <ArrowRight size={14} aria-hidden="true" />
                </Link>
            </div>
        </DevicePanel>
    );
}
