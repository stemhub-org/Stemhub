"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DevicePanel } from "@/components/ui/DevicePanel";
import { DeviceScreen } from "@/components/ui/DeviceScreen";
import { apiFetchResponse } from "@/lib/api";
import { cn } from "@/lib/utils";
import { waveformOf } from "@/lib/waveform";
import { PreviewDownload } from "./PreviewDownload";

const BARS = 140;
const SEEK_STEP = 5;

function formatTime(time: number): string {
    if (!time || Number.isNaN(time)) return "0:00";
    return `${Math.floor(time / 60)}:${Math.floor(time % 60).toString().padStart(2, "0")}`;
}

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    // space already means something on these: typing, or pressing the focused control
    const controls = ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"];
    return target.isContentEditable || controls.includes(target.tagName) || target.getAttribute("role") === "slider";
}

/** Loads a project's preview while mounted, and frees it on unmount. */
function usePreview(projectId: string | null): { url: string | null; peaks: number[] | null } {
    const [preview, setPreview] = useState<{ url: string | null; peaks: number[] | null }>({ url: null, peaks: null });

    useEffect(() => {
        if (!projectId) return;
        let objectUrl: string | null = null;
        let cancelled = false;

        apiFetchResponse(`/projects/${projectId}/preview`)
            .then((response) => response.blob())
            .then(async (blob) => {
                if (cancelled) return;
                objectUrl = URL.createObjectURL(blob);
                setPreview({ url: objectUrl, peaks: null });
                const peaks = await waveformOf(blob, BARS);
                if (!cancelled) setPreview({ url: objectUrl, peaks });
            })
            .catch((err) => console.error("Failed to load audio:", err));

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [projectId]);

    return preview;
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
    const { url, peaks } = usePreview(projectId);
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
                meta={projectId ? `${formatTime(currentTime)} / ${formatTime(duration)}` : undefined}
            >
                {projectId ? (
                    <div
                        role="slider"
                        tabIndex={ready ? 0 : -1}
                        aria-label="Seek"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(duration)}
                        aria-valuenow={Math.round(currentTime)}
                        aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
                        onKeyDown={onSeekKey}
                        onClick={(event) => {
                            const rect = event.currentTarget.getBoundingClientRect();
                            seek(((event.clientX - rect.left) / rect.width) * duration);
                        }}
                        className={cn(
                            "relative flex h-20 items-center justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                            ready && "cursor-pointer"
                        )}
                    >
                        {bars.map((peak, index) => (
                            <span
                                key={index}
                                aria-hidden="true"
                                className={cn("w-[2px]", index / BARS < progress ? "bg-foreground" : "bg-foreground/25")}
                                style={{ height: `${Math.max(4, peak * 100)}%` }}
                            />
                        ))}
                        {/* the playhead */}
                        <span aria-hidden="true" className="absolute inset-y-0 w-[2px] bg-accent" style={{ left: `${progress * 100}%` }} />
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
