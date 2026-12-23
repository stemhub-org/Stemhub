"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { usePlaybackPaint } from "@/lib/usePlaybackPaint";
import { formatPlayTime, usePreview } from "@/lib/usePreview";
import { AudioUploadButton } from "./AudioUploadButton";
import { PreviewDownload } from "./PreviewDownload";
import { VolumeControl } from "./VolumeControl";
import { Waveform } from "./Waveform";

const BARS = 180;

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    // space already means something on these: typing, or pressing the focused control
    const controls = ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"];
    return target.isContentEditable || controls.includes(target.tagName) || target.getAttribute("role") === "slider";
}

/** Runs the action when Space is pressed outside a control. */
function useSpaceKey(action: () => void) {
    const latest = useRef(action);
    // before the next key can arrive, so a press right after the audio loads isn't lost
    useLayoutEffect(() => {
        latest.current = action;
    });
    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key !== " " || isTyping(event.target)) return;
            event.preventDefault();
            latest.current();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);
}

interface ProjectAudioPlayerProps {
    projectId: string;
    projectName: string;
    hasPreview: boolean;
    /** called after new audio is uploaded; without it, the audio can't be added or replaced */
    onUploaded?: () => void;
}

export function ProjectAudioPlayer({ projectId, projectName, hasPreview, onUploaded }: ProjectAudioPlayerProps) {
    // new audio has the same address: a fresh key loads it instead of keeping the old one
    const [upload, setUpload] = useState(0);
    const onSuccess = onUploaded && (() => (setUpload((count) => count + 1), onUploaded()));

    if (!hasPreview) {
        return (
            <section aria-label="Lecteur" className="player player-empty">
                <div>
                    <h2 className="player-title">Pas encore d’audio</h2>
                    <p>{onSuccess ? "Ajoute un export de ton morceau pour l’écouter ici." : "Personne n’a encore ajouté d’export de ce morceau."}</p>
                </div>
                {onSuccess && <AudioUploadButton projectId={projectId} onSuccess={onSuccess} />}
            </section>
        );
    }
    return <Player key={`${projectId}-${upload}`} projectId={projectId} projectName={projectName} onUploaded={onSuccess} />;
}

function Player({ projectId, projectName, onUploaded }: { projectId: string; projectName: string; onUploaded?: () => void }) {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [playError, setPlayError] = useState(false);
    const { url, peaks, failed } = usePreview(projectId, BARS);
    const ready = url !== null;
    const waveform = usePlaybackPaint<HTMLDivElement>(audioRef, isPlaying, ready);

    const togglePlay = () => {
        const audio = audioRef.current;
        if (!audio || !ready) return;
        if (audio.paused) audio.play().catch(() => setPlayError(true));
        else audio.pause();
    };
    const seek = (time: number) => {
        if (!audioRef.current || !ready) return;
        audioRef.current.currentTime = Math.min(Math.max(time, 0), duration);
    };
    useSpaceKey(togglePlay);

    return (
        <section aria-label="Lecteur" className="player">
            {ready && (
                <audio
                    ref={audioRef}
                    src={url}
                    onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                    onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                    onError={() => setPlayError(true)}
                    onPlay={() => {
                        setPlayError(false);
                        setIsPlaying(true);
                    }}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                />
            )}
            <div className="player-head">
                <button type="button" className="player-play" aria-label={isPlaying ? "Pause" : "Lecture"} disabled={!ready} onClick={togglePlay}>
                    {isPlaying ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
                </button>
                <div className="min-w-0 flex-1">
                    <h2 className="player-title">{projectName}</h2>
                    <p className="player-time">
                        {formatPlayTime(currentTime)} / {formatPlayTime(duration)}
                    </p>
                </div>
                {ready && <VolumeControl audioRef={audioRef} />}
                {onUploaded && <AudioUploadButton projectId={projectId} replace onSuccess={onUploaded} />}
                <PreviewDownload projectId={projectId} projectName={projectName} />
            </div>
            <Waveform ref={waveform} peaks={peaks} bars={BARS} currentTime={currentTime} duration={duration} ready={ready} onSeek={seek} />
            {(failed || playError) && (
                <p role="alert" className="text-sm text-signal-text">
                    Impossible de lire cet audio. Recharge la page ou télécharge-le.
                </p>
            )}
        </section>
    );
}
