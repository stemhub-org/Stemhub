"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useTheme } from "next-themes";
import { DayIcon, NightIcon } from "@/components/StudioIcons";
import { useHydrated } from "@/lib/useHydrated";
import { cn } from "@/lib/utils";

// no tick at the ends: the knob rests there
const TICKS = [25, 50, 75];
const KEY_STEP = 0.25;
// how long the knob takes to reach an end, in ms (matches duration-250)
const KNOB_GLIDE = 250;

/**
 * Night and Day at both ends of a fader. The knob can be dragged, with the mouse or the arrow keys,
 * and the theme only changes once it is let go at an end. `compact` keeps the two ends alone.
 */
export function ThemeSwitch({ className, compact = false }: { className?: string; compact?: boolean }) {
    const { resolvedTheme, setTheme } = useTheme();
    // the server doesn't know the theme, so nothing is selected until hydration
    const hydrated = useHydrated();
    const current = hydrated ? resolvedTheme : undefined;
    // where the knob is while it's held, from 0 (Night) to 1 (Day)
    const [held, setHeld] = useState<number | null>(null);
    // true once the pointer moves while pressed: the knob then follows it without easing
    const [dragging, setDragging] = useState(false);
    const pressedRef = useRef(false);
    const settleRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const trackRef = useRef<HTMLDivElement>(null);
    const position = held ?? (current === "light" ? 1 : 0);
    useEffect(() => () => clearTimeout(settleRef.current), []);

    const release = (at: number) => {
        if (at >= 0.9) setTheme("light");
        else if (at <= 0.1) setTheme("dark");
        // let go halfway, the knob slides back to the theme in use
        setHeld(null);
    };

    const pointerAt = (event: PointerEvent) => {
        const track = trackRef.current?.getBoundingClientRect();
        if (!track) return 0;
        return Math.min(1, Math.max(0, (event.clientX - track.left) / track.width));
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const moves: Record<string, number> = { ArrowLeft: -KEY_STEP, ArrowDown: -KEY_STEP, ArrowRight: KEY_STEP, ArrowUp: KEY_STEP };
        if (event.key === "Home") setHeld(0);
        else if (event.key === "End") setHeld(1);
        else if (event.key in moves) setHeld(Math.min(1, Math.max(0, position + moves[event.key])));
        else return;
        event.preventDefault();
    };
    // the arrow keys move the knob; letting go of the key at an end switches the theme
    const onKeyUp = () => {
        if (held === 0 || held === 1) release(held);
    };

    const end = (value: "dark" | "light", label: string, Icon: typeof NightIcon) => {
        const selected = current === value;
        return (
            <button
                type="button"
                aria-pressed={selected}
                aria-label={label}
                title={label}
                onClick={() => setTheme(value)}
                className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full transition-[color,box-shadow] duration-300",
                    "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground",
                    selected
                        ? "text-foreground ring-[1.5px] ring-foreground dark:ring-primary"
                        : "text-foreground-muted hover:text-foreground"
                )}
            >
                <Icon size={16} />
            </button>
        );
    };

    return (
        <div role="group" aria-label="Theme" className={cn("flex items-center gap-3", className)}>
            {end("dark", "Night", NightIcon)}
            {!compact && (
                <div
                    ref={trackRef}
                    // a tall invisible hit area: pressing anywhere on the track grabs the knob there
                    onPointerDown={(event) => {
                        event.currentTarget.setPointerCapture(event.pointerId);
                        clearTimeout(settleRef.current);
                        pressedRef.current = true;
                        setHeld(pointerAt(event));
                    }}
                    onPointerMove={(event) => {
                        if (!pressedRef.current) return;
                        setDragging(true);
                        setHeld(pointerAt(event));
                    }}
                    onPointerUp={(event) => {
                        if (!pressedRef.current) return;
                        pressedRef.current = false;
                        setDragging(false);
                        // let go, the knob glides at once to the nearer end; the theme follows once it lands,
                        // so repainting the page never holds the knob still
                        const day = pointerAt(event) >= 0.5;
                        setHeld(day ? 1 : 0);
                        settleRef.current = setTimeout(() => {
                            setTheme(day ? "light" : "dark");
                            setHeld(null);
                        }, KNOB_GLIDE);
                    }}
                    onPointerCancel={() => {
                        pressedRef.current = false;
                        setDragging(false);
                        setHeld(null);
                    }}
                    className="relative h-1.5 flex-1 cursor-pointer touch-none bg-well shadow-[inset_0_0_0_1px_var(--line)] before:absolute before:inset-x-0 before:-inset-y-3 before:content-['']"
                >
                    {TICKS.map((tick) => (
                        <span key={tick} aria-hidden="true" className="absolute top-3 h-1.5 w-px bg-foreground-muted" style={{ left: `${tick}%` }} />
                    ))}
                    <span
                        role="slider"
                        tabIndex={0}
                        aria-label="Theme fader"
                        aria-valuemin={0}
                        aria-valuemax={1}
                        aria-valuenow={position}
                        aria-valuetext={position >= 0.5 ? "Day" : "Night"}
                        onKeyDown={onKeyDown}
                        onKeyUp={onKeyUp}
                        onBlur={() => setHeld(null)}
                        className={cn(
                            "absolute -top-2 h-5.5 w-3.5 cursor-grab touch-none border-[1.5px] border-ink bg-foreground active:cursor-grabbing",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
                            !dragging && "transition-[left] duration-250 ease-snap motion-reduce:transition-none",
                            !current && "opacity-0"
                        )}
                        style={{ left: `calc(${position} * (100% - 0.875rem))` }}
                    />
                </div>
            )}
            {end("light", "Day", DayIcon)}
        </div>
    );
}
