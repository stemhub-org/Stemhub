"use client";
import { useEffect, useRef } from "react";
import type { MotionState, SceneName } from "./sculpture";

export function Stage({ scene, playing = false, version = 2, mode = 0, beat }: Partial<MotionState> & { scene: SceneName }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const motion = useRef({ playing, version, mode, beat });
    useEffect(() => {
        motion.current = { playing, version, mode, beat };
    }, [playing, version, mode, beat]);
    useEffect(() => {
        if (!window.IntersectionObserver) return;
        const node = canvas.current!;
        let end: (() => void) | undefined,
            disposed = false;
        const prefetch = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                prefetch.disconnect();
                void import("./sculpture")
                    .then(({ mount }) => {
                        if (!disposed && node.getContext("webgl2", { alpha: true, antialias: true }))
                            end = mount(node, scene, () => motion.current);
                    })
                    .catch(() => {
                        delete node.dataset.ready;
                    });
            },
            { rootMargin: "310px" },
        );
        prefetch.observe(node);
        return () => {
            disposed = true;
            prefetch.disconnect();
            end?.();
        };
    }, [scene]);
    return (
        <div className={"sound-art art-" + scene} aria-hidden="true">
            <canvas ref={canvas} />
            <svg viewBox="0 0 1200 700" preserveAspectRatio="none" fill="none">
                {Array.from({ length: 72 }, (_, i) => (
                    <path
                        key={i}
                        stroke={i % 14 ? "#dadde1" : "#dafa70"}
                        opacity={0.12 + i * 0.002}
                        strokeWidth=".8"
                        d={`M-10 ${110 + i * 4} C300 ${180 + i * 10} 340 ${720 - i * 5} 650 ${570 - i * 0.7} S980 ${100 + i * 8} 1210 ${130 + 4 * i}`}
                    />
                ))}
            </svg>
        </div>
    );
}
