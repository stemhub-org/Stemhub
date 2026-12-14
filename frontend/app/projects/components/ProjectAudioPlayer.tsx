"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DevicePanel } from "@/components/ui/DevicePanel";
import { DeviceScreen } from "@/components/ui/DeviceScreen";
import { formatPlayTime, usePreview } from "@/lib/usePreview";
import { cn } from "@/lib/utils";
import { PreviewDownload } from "./PreviewDownload";

const BARS = 140;
const SEEK_STEP = 5;

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    // space already means something on these: typing, or pressing the focused control
    const controls = ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"];
    return target.isContentEditable || controls.includes(target.tagName) || target.getAttribute("role") === "slider";
}

interface ProjectAudioPlayerProps {
    projectId?: string | null;
    projectName?: string;
    hasPreview?: boolean;
}

export function ProjectAudioPlayer({ projectId, projectName, hasPreview }: ProjectAudioPlayerProps) {
    // remount per project and preview, so playback never leaks between them
    const previewProjectId = projectId && hasPreview ? projectId : null;
    return <PreviewPlayer key={previewProjectId ?? "none"} projectId={previewProjectId} projectName={projectName} />;
}

function PreviewPlayer({ projectId, projectName }: { projectId: string | null; projectName?: string }) {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const { url, peaks } = usePreview(projectId, BARS);
    const ready = projectId !== null && url !== null;
    const progress = duration > 0 ? currentTime / duration : 0;

    const togglePlay = () => {
        const audio = audioRef.current;
        if (!audio || !ready) return;
        if (audio.paused) audio.play().catch(console.error);
        else audio.pause();
    };

    const seek = (time: number) => {
        if (!audioRef.current || !ready) return;
        audioRef.current.currentTime = Math.min(Math.max(time, 0), duration);
    };

    const toggle = useRef(togglePlay);
    useEffect(() => {
        toggle.current = togglePlay;
    });
    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key !== " " || isTyping(event.target)) return;
            event.preventDefault();
            toggle.current();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    const onSeekKey = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "ArrowRight") seek(currentTime + SEEK_STEP);
        else if (event.key === "ArrowLeft") seek(currentTime - SEEK_STEP);
        else return;
        event.preventDefault();
    };

    // until the real waveform is decoded, a flat line
    const bars = peaks ?? new Array<number>(BARS).fill(0);
    // where the pointer hovers over the waveform, from 0 to 1, to read the time before seeking
    const [hoverAt, setHoverAt] = useState<number | null>(null);
    const pointerAt = (event: { clientX: number; currentTarget: HTMLElement }) => {
        const rect = event.currentTarget.getBoundingClientRect();
        return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    };
    const hovering = ready && hoverAt !== null;

    return (
        <DevicePanel label="Project preview" serial={projectId ? "Mixdown" : "No preview"}>
            {ready && (
                <audio
                    ref={audioRef}
                    src={url}
                    onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                    onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                />
            )}
            <DeviceScreen
                status={projectId ? projectName || "Mixdown" : "No preview yet"}
                meta={projectId ? `${formatPlayTime(currentTime)} / ${formatPlayTime(duration)}` : undefined}
            >
                {projectId ? (
                    <div
                        role="slider"
                        tabIndex={ready ? 0 : -1}
                        aria-label="Seek"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(duration)}
                        aria-valuenow={Math.round(currentTime)}
                        aria-valuetext={`${formatPlayTime(currentTime)} of ${formatPlayTime(duration)}`}
                        onKeyDown={onSeekKey}
                        onClick={(event) => seek(pointerAt(event) * duration)}
                        onPointerMove={(event) => setHoverAt(pointerAt(event))}
                        onPointerLeave={() => setHoverAt(null)}
                        className={cn(
                            "relative flex h-20 items-center justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                            ready && "cursor-pointer"
                        )}
                    >
                        {bars.map((peak, index) => (
                            <span
                                key={index}
                                aria-hidden="true"
                                className={cn(
                                    "w-[2px]",
                                    index / BARS < progress
                                        ? "bg-foreground"
                                        : hovering && index / BARS < hoverAt
                                          ? "bg-foreground/55"
                                          : "bg-foreground/25"
                                )}
                                style={{ height: `${Math.max(4, peak * 100)}%` }}
                            />
                        ))}
                        {/* the playhead */}
                        <span aria-hidden="true" className="absolute inset-y-0 w-[2px] bg-accent" style={{ left: `${progress * 100}%` }} />
                        {/* under the pointer: a thin line and the time it points at, like scrubbing in a DAW */}
                        {hovering && (
                            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-foreground/70" style={{ left: `${hoverAt * 100}%` }}>
                                <span className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full bg-well px-1.5 py-0.5 text-[0.625rem] font-extrabold tracking-[0.1em] text-accent tabular-nums shadow-[inset_0_0_0_1px_var(--line)]">
                                    {formatPlayTime(hoverAt * duration)}
                                </span>
                            </span>
                        )}
                    </div>
                ) : (
                    <p className="text-sm text-foreground-muted">Upload a mixdown to hear it here.</p>
                )}
            </DeviceScreen>
            <div className="flex flex-wrap items-center gap-4">
                <Button size="lg" square aria-label={isPlaying ? "Pause" : "Play"} disabled={!ready} onClick={togglePlay}>
                    {isPlaying ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                </Button>
                {ready && <span className="hidden caps-label text-foreground-muted sm:inline">Space to play · arrows to seek</span>}
                <PreviewDownload
                    projectId={projectId}
                    projectName={projectName}
                    hasPreview={projectId !== null}
                    className="ml-auto"
                />
            </div>
        </DevicePanel>
    );
}
