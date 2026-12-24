"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { LoaderCircle, Pause, Play, Plus } from "lucide-react";
import { clockLabel, usePlaybackPaint } from "@/lib/usePlaybackPaint";
import { Disc } from "@/components/Disc";
import { Button } from "@/components/ui/Button";
import { apiFetchResponse } from "@/lib/api";
import type { Project } from "@/types/project";

type Props = { preview?: Project; onCreate: () => void; children: ReactNode };
export function StudioStage(props: Props) {
    return <Deck key={props.preview?.id} {...props} />;
}

function Deck({ preview, onCreate, children }: Props) {
    const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const player = useRef<HTMLAudioElement>(null);

    const request = useRef<AbortController | null>(null);
    const playing = state === "playing";
    const stage = usePlaybackPaint<HTMLElement>(player, playing, !!preview);
    const loading = state === "loading";
    useEffect(() => {
        const audio = player.current;
        return () => {
            request.current?.abort();
            if (audio?.src) {
                audio.pause();
                URL.revokeObjectURL(audio.src);
            }
        };
    }, []);
    async function toggle() {
        const audio = player.current;
        if (!preview || !audio || loading) return;
        if (!audio.paused) {
            audio.pause();
            return;
        }
        const controller = new AbortController();
        request.current = controller;
        try {
            setState("loading");
            if (!audio.src || audio.error) {
                if (audio.src) URL.revokeObjectURL(audio.src);
                const response = await apiFetchResponse("/projects/" + preview.id + "/preview", { signal: controller.signal });
                const blob = await response.blob();
                if (controller.signal.aborted) return;
                audio.src = URL.createObjectURL(blob);
            }
            await audio.play();
        } catch {
            if (!controller.signal.aborted) setState("error");
        }
    }
    function aim(x: number, y: number) {
        const style = stage.current?.style;
        style?.setProperty("--yaw", x * 16 + "deg");
        style?.setProperty("--pitch", y * -14 + "deg");
    }
    const label = (playing ? "Mettre en pause " : "Écouter ") + (preview?.name ?? "");
    return (
        <header
            ref={stage}
            className="stage"
            data-playing={playing}
            onPointerMove={(e) => {
                if (e.pointerType !== "mouse") return;
                const r = e.currentTarget.getBoundingClientRect();
                aim((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
            }}
            onPointerLeave={() => aim(0, 0)}
        >
            <div className="scene" aria-hidden="true">
                <div className="dust" />
                <div className="orbit" />
            </div>
            <div className="stage-copy">
                <h1>
                    Ton <em>travail.</em>
                </h1>
                {children}
                <div className="transport">
                    <Button icon={<Plus size={17} />} onClick={onCreate}>
                        Nouveau projet
                    </Button>
                    {preview && (
                        <button aria-label={label} className="listen" disabled={loading} onClick={toggle}>
                            {loading ? (
                                <LoaderCircle className="animate-spin" size={16} />
                            ) : playing ? (
                                <Pause size={14} fill="currentColor" />
                            ) : (
                                <Play size={13} fill="currentColor" />
                            )}
                            <span className="truncate">{preview.name}</span>
                        </button>
                    )}
                </div>
                {duration > 0 && state !== "error" && (
                    <div className="stage-seek">
                        <time>{clockLabel(time)}</time>
                        <input
                            aria-label="Position de lecture"
                            type="range"
                            min={0}
                            max={duration}
                            step={0.05}
                            value={time}
                            aria-valuetext={clockLabel(time) + " sur " + clockLabel(duration)}
                            onChange={(e) => {
                                const seconds = e.target.valueAsNumber;
                                if (player.current) player.current.currentTime = seconds;
                                setTime(seconds);
                            }}
                        />
                        <time>{clockLabel(duration)}</time>
                    </div>
                )}
                {state === "error" && <p role="alert">Lecture impossible. Réessaie.</p>}
            </div>
            <div className="platter">
                {preview ? (
                    <button
                        type="button"
                        tabIndex={-1}
                        title={label}
                        aria-label={label + ", pochette"}
                        disabled={loading}
                        onClick={toggle}
                    >
                        <Disc />
                    </button>
                ) : (
                    <Disc />
                )}
            </div>
            {preview && (
                <audio
                    ref={player}
                    onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
                    onPlaying={() => setState("playing")}
                    onPause={() => setState("idle")}
                    onEnded={() => {
                        setState("idle");
                        setTime(0);
                    }}
                    onTimeUpdate={(e) => {
                        const a = e.currentTarget;
                        setTime(a.ended ? 0 : a.currentTime);
                    }}
                />
            )}
        </header>
    );
}
