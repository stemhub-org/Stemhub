"use client";

import { useEffect, useState } from "react";
import { apiFetchResponse } from "@/lib/api";
import { waveformOf } from "@/lib/waveform";

/** "1:05" for 65 seconds; "0:00" while the length is unknown. */
export function formatPlayTime(time: number): string {
    if (!time || Number.isNaN(time)) return "0:00";
    return `${Math.floor(time / 60)}:${Math.floor(time % 60).toString().padStart(2, "0")}`;
}

type Preview = { url: string | null; peaks: number[] | null };

/** Loads a project's preview while mounted (none while `projectId` is null), and frees it on unmount. */
export function usePreview(projectId: string | null, bars: number): Preview & { failed: boolean } {
    const [preview, setPreview] = useState<Preview>({ url: null, peaks: null });
    const [failed, setFailed] = useState(false);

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
                const peaks = await waveformOf(blob, bars);
                if (!cancelled) setPreview({ url: objectUrl, peaks });
            })
            .catch((err) => {
                console.error("Failed to load audio:", err);
                if (!cancelled) setFailed(true);
            });

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [projectId, bars]);

    return { ...preview, failed };
}
