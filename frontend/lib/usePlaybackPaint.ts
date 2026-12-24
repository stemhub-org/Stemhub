import { useEffect, useRef, type RefObject } from "react";

export function clockLabel(seconds: number) {
    const time = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    return Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0");
}

/** Paint from the media clock without rerendering React on every frame. */
export function usePlaybackPaint<T extends HTMLElement>(audioRef: RefObject<HTMLAudioElement | null>, playing: boolean, ready: boolean) {
    const target = useRef<T>(null);
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio || !ready) return;
        let frame = 0;
        const paint = () => {
            const fraction = audio.duration && !audio.ended ? audio.currentTime / audio.duration : 0;
            target.current?.style.setProperty("--position", 100 * fraction + "%");
        };
        function tick() {
            paint();
            frame = requestAnimationFrame(tick);
        }
        paint();
        const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        if (playing && !preference?.matches) frame = requestAnimationFrame(tick);
        audio.addEventListener("timeupdate", paint);
        audio.addEventListener("seeking", paint);
        return () => {
            cancelAnimationFrame(frame);
            audio.removeEventListener("timeupdate", paint);
            audio.removeEventListener("seeking", paint);
        };
    }, [audioRef, ready, playing]);
    return target;
}
