"use client";

import { useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref } from "react";
import { formatPlayTime } from "@/lib/usePreview";
import { cn } from "@/lib/utils";

const SEEK_STEP = 5;

interface WaveformProps {
    /** Loudness of each bar, 0 to 1; null until the file is decoded (a flat line). */
    peaks: number[] | null;
    bars: number;
    currentTime: number;
    duration: number;
    ready: boolean;
    onSeek: (time: number) => void;
    /** gets the --position the playhead follows, see usePlaybackPaint */
    ref?: Ref<HTMLDivElement>;
    className?: string;
}

const fractionAt = (event: MouseEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return width === 0 ? 0 : Math.min(1, Math.max(0, (event.clientX - left) / width));
};

/** The sound drawn as bars, played part in lime. A slider: click, drag, or use the arrows to move. */
export function Waveform({ peaks, bars, currentTime, duration, ready, onSeek, ref, className }: WaveformProps) {
    const [hover, setHover] = useState<number | null>(null);
    const heights = peaks ?? new Array<number>(bars).fill(0);

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const target = { Home: 0, End: duration, ArrowRight: currentTime + SEEK_STEP, ArrowLeft: currentTime - SEEK_STEP }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        onSeek(target);
    };
    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const fraction = fractionAt(event);
        setHover(fraction);
        if (event.buttons === 1) onSeek(fraction * duration);
    };

    return (
        <div
            role="slider"
            ref={ref}
            tabIndex={ready ? 0 : -1}
            aria-label="Position"
            aria-disabled={!ready || undefined}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            aria-valuetext={`${formatPlayTime(currentTime)} sur ${formatPlayTime(duration)}`}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
                if (ready && event.button === 0) event.currentTarget.setPointerCapture?.(event.pointerId);
            }}
            onPointerLeave={() => setHover(null)}
            onPointerMove={onPointerMove}
            onClick={(event) => onSeek(fractionAt(event) * duration)}
            className={cn("waveform", ready && "cursor-pointer", className)}
        >
            {ready && hover !== null && (
                <span className="cue" style={{ left: `${100 * hover}%` }}>
                    {formatPlayTime(hover * duration)}
                </span>
            )}
            {["base", "played"].map((layer) => (
                <span className={`wave-layer ${layer}`} aria-hidden="true" key={layer}>
                    {heights.map((peak, index) => (
                        <i key={index} style={{ height: `${Math.max(3, peak * 100)}%`, animationDelay: `${index * 1.3}ms` }} />
                    ))}
                </span>
            ))}
            {ready && <span aria-hidden="true" className="wave-needle" />}
        </div>
    );
}
