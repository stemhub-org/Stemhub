"use client";

import { useState } from "react";

/**
 * A figure that rolls like a mechanical counter when it changes under the reader's eyes:
 * the old value leaves upwards, the new one comes up from below. Nothing moves on first show.
 */
export function RollingNumber({ value }: { value: string | number }) {
    const [current, setCurrent] = useState(value);
    const [previous, setPrevious] = useState<string | number | null>(null);
    if (value !== current) {
        setPrevious(current);
        setCurrent(value);
    }

    return (
        // both values share one grid cell: the box is as wide as the wider one, one line high
        <span className="inline-grid overflow-hidden align-bottom">
            {previous !== null && (
                <span
                    aria-hidden="true"
                    className="[grid-area:1/1] animate-[roll-out_0.6s_var(--ease-snap)_forwards] motion-reduce:hidden"
                    onAnimationEnd={() => setPrevious(null)}
                >
                    {previous}
                </span>
            )}
            <span key={current} className={previous !== null ? "[grid-area:1/1] motion-safe:animate-[roll-in_0.6s_var(--ease-snap)]" : "[grid-area:1/1]"}>
                {current}
            </span>
        </span>
    );
}
