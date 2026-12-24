"use client";

import { useState, type RefObject } from "react";
import { Volume2, VolumeX } from "lucide-react";

/** Mute button and volume slider of an audio element. */
export function VolumeControl({ audioRef }: { audioRef: RefObject<HTMLAudioElement | null> }) {
    const [volume, setVolume] = useState(1);
    const [muted, setMuted] = useState(false);
    const silent = muted || volume === 0;

    const apply = (nextVolume: number, nextMuted: boolean) => {
        setVolume(nextVolume);
        setMuted(nextMuted);
        if (!audioRef.current) return;
        audioRef.current.volume = nextVolume;
        audioRef.current.muted = nextMuted;
    };

    return (
        <div className="volume-group">
            <button
                type="button"
                aria-label={silent ? "Remettre le son" : "Couper le son"}
                onClick={() => apply(volume === 0 ? 1 : volume, !silent)}
            >
                {silent ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}
            </button>
            <input
                type="range"
                aria-label="Volume"
                min="0"
                max="1"
                step="0.01"
                value={muted ? 0 : volume}
                onChange={(event) => apply(event.currentTarget.valueAsNumber, false)}
            />
        </div>
    );
}
