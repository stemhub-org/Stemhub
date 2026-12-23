"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { apiFetchResponse, errorMessage } from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { formatBytes } from "@/lib/format";
import { useVersionAssets } from "@/lib/queries";
import { playableType, SOUND_FAMILIES, soundFamily, soundParts, soundUrl, type SoundFamily } from "@/lib/sounds";
import { formatPlayTime } from "@/lib/usePreview";
import { usePlaybackPaint } from "@/lib/usePlaybackPaint";
import { waveformOf } from "@/lib/waveform";
import { cn } from "@/lib/utils";
import type { AssetSummary } from "@/types/project";
import { Waveform } from "./Waveform";

const BARS = 64;

async function loadSound(projectId: string, asset: AssetSummary): Promise<Blob> {
    const response = await apiFetchResponse(soundUrl(projectId, asset));
    const bytes = await response.arrayBuffer();
    // stored without its type, which some browsers need to play it
    return new Blob([bytes], { type: playableType(asset) ?? "application/octet-stream" });
}

interface SoundRowProps {
    projectId: string;
    asset: AssetSummary;
    /** one sound plays at a time: this row's turn */
    active: boolean;
    onActivate: () => void;
}

function SoundRow({ projectId, asset, active, onActivate }: SoundRowProps) {
    const toast = useToast();
    const { file, folder } = soundParts(asset);
    const [busy, setBusy] = useState(false);

    const download = async () => {
        setBusy(true);
        try {
            saveBlob(await loadSound(projectId, asset), file);
        } catch (error) {
            toast.error(errorMessage(error, `Impossible de télécharger ${file}.`));
        } finally {
            setBusy(false);
        }
    };

    return (
        <li className="sound-row">
            {playableType(asset) ? (
                <SoundPlayer projectId={projectId} asset={asset} file={file} folder={folder} active={active} onActivate={onActivate} />
            ) : (
                <SoundName file={file} folder={folder} className="sound-silent" />
            )}
            <span className="sound-size">
                {(file.split(".").pop() ?? "").toUpperCase()} · {formatBytes(asset.size_bytes)}
            </span>
            <Button
                variant="icon"
                size="sm"
                icon={<Download size={16} aria-hidden="true" />}
                loading={busy}
                aria-label={`Télécharger ${file}`}
                title="Télécharger"
                onClick={() => void download()}
            />
        </li>
    );
}

function SoundName({ file, folder, className }: { file: string; folder: string; className?: string }) {
    return (
        <span className={cn("sound-name", className)}>
            <strong title={file}>{file.replace(/\.[^.]+$/, "")}</strong>
            {folder && <span title={folder}>{folder}</span>}
        </span>
    );
}

/** The file is only fetched the first time it's played: a project can hold hundreds of megabytes. */
function SoundPlayer({ projectId, asset, file, folder, active, onActivate }: SoundRowProps & { file: string; folder: string }) {
    const toast = useToast();
    const audioRef = useRef<HTMLAudioElement>(null);
    const [sound, setSound] = useState<{ url: string; peaks: number[] | null } | null>(null);
    const [loading, setLoading] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const url = sound?.url ?? null;
    const waveform = usePlaybackPaint<HTMLDivElement>(audioRef, isPlaying, url !== null);

    useEffect(() => {
        if (url) return () => URL.revokeObjectURL(url);
    }, [url]);
    useEffect(() => {
        if (!active) audioRef.current?.pause();
    }, [active]);

    const toggle = async () => {
        onActivate();
        const audio = audioRef.current;
        if (audio) {
            if (audio.paused) void audio.play().catch(() => toast.error(`Impossible de lire ${file}.`));
            else audio.pause();
            return;
        }
        setLoading(true);
        try {
            const blob = await loadSound(projectId, asset);
            setSound({ url: URL.createObjectURL(blob), peaks: await waveformOf(blob, BARS) });
        } catch (error) {
            toast.error(errorMessage(error, `Impossible de lire ${file}.`));
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <Button
                variant="secondary"
                size="sm"
                square
                className="sound-play"
                loading={loading}
                aria-label={`${isPlaying ? "Mettre en pause" : "Écouter"} ${file}`}
                icon={isPlaying ? <Pause size={13} fill="currentColor" aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
                onClick={() => void toggle()}
            />
            <SoundName file={file} folder={folder} />
            {sound && (
                <>
                    <audio
                        ref={audioRef}
                        src={sound.url}
                        autoPlay={active}
                        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onEnded={() => setIsPlaying(false)}
                        onError={() => toast.error(`Impossible de lire ${file}.`)}
                    />
                    <Waveform
                        ref={waveform}
                        className="sound-wave"
                        peaks={sound.peaks}
                        bars={BARS}
                        currentTime={currentTime}
                        duration={duration}
                        ready
                        onSeek={(time) => {
                            if (audioRef.current) audioRef.current.currentTime = Math.min(Math.max(time, 0), duration);
                        }}
                    />
                    <span className="sound-time">{formatPlayTime(duration)}</span>
                </>
            )}
        </>
    );
}

/** One file after the other, so a big project doesn't fill the memory. */
function DownloadAll({ projectId, sounds }: { projectId: string; sounds: AssetSummary[] }) {
    const toast = useToast();
    const [done, setDone] = useState<number | null>(null);

    const downloadAll = async () => {
        const failed: string[] = [];
        for (const [index, asset] of sounds.entries()) {
            setDone(index);
            const { file } = soundParts(asset);
            try {
                saveBlob(await loadSound(projectId, asset), file);
            } catch {
                failed.push(file);
            }
        }
        setDone(null);
        if (failed.length > 0) toast.error(`Impossible de télécharger ${failed.join(", ")}.`);
    };

    return (
        <Button
            variant="secondary"
            size="sm"
            icon={<Download size={16} aria-hidden="true" />}
            loading={done !== null}
            onClick={() => void downloadAll()}
        >
            {done === null ? "Tout télécharger" : `${done + 1} sur ${sounds.length}`}
        </Button>
    );
}

type Filter = SoundFamily | "all";

/** The audio and MIDI files of the newest version, grouped by kind of sound. */
export function SoundsTab({ projectId, versionId }: { projectId: string; versionId: string | null }) {
    const { data, isPending, isError, error, refetch } = useVersionAssets(versionId);
    const [filter, setFilter] = useState<Filter>("all");
    const [activeId, setActiveId] = useState<string | null>(null);

    if (!versionId) {
        return <p className="text-foreground-muted">Pas encore de sons. Ils arrivent avec la première version enregistrée depuis FL Studio.</p>;
    }
    if (isPending) return <div aria-busy="true" aria-label="Chargement des sons" className="h-64 bg-foreground/[0.04]" />;
    if (isError) return <ErrorState title="Impossible de charger les sons" error={error} onRetry={() => void refetch()} />;
    if (data.length === 0) return <p className="text-foreground-muted">Aucun fichier audio ou MIDI dans cette version.</p>;

    const groups = SOUND_FAMILIES.map((family) => ({ ...family, sounds: data.filter((asset) => soundFamily(asset) === family.value) })).filter(
        (group) => group.sounds.length > 0,
    );
    const filters: { value: Filter; label: string }[] = [{ value: "all", label: "Tous" }, ...groups];
    const shown = filter === "all" ? groups : groups.filter((group) => group.value === filter);
    const shownSounds = shown.flatMap((group) => group.sounds);

    return (
        <div className="flex flex-col gap-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Type de son" className="sound-filters">
                    {filters.map(({ value, label }) => (
                        <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                            {label}
                        </button>
                    ))}
                </div>
                <DownloadAll projectId={projectId} sounds={shownSounds} />
            </div>
            {shown.map((group) => (
                <section key={group.value} aria-labelledby={`sounds-${group.value}`}>
                    <h2 id={`sounds-${group.value}`} className="project-subtitle">
                        {group.label}
                    </h2>
                    <ul className="mt-2">
                        {group.sounds.map((asset) => (
                            <SoundRow
                                key={asset.id}
                                projectId={projectId}
                                asset={asset}
                                active={activeId === asset.id}
                                onActivate={() => setActiveId(asset.id)}
                            />
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}
