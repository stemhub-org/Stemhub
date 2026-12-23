import { useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface ChoiceChipsProps<T extends string> {
    legend: string;
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    /** chips: separate tags that wrap. joined: one block, like a two-position switch. */
    variant?: "chips" | "joined";
    /** keep the legend for screen readers only */
    hideLegend?: boolean;
    className?: string;
}

type Block = { top: number; left: number; right: number; height: number; forward: boolean; animate: boolean };

// the leading edge leaves first and the other one follows, so the Lime block stretches then gathers
const EASE = "var(--ease-snap)";
function slide(forward: boolean): string {
    const [lead, trail] = forward ? ["right", "left"] : ["left", "right"];
    return `${lead} 300ms ${EASE}, ${trail} 300ms ${EASE} 100ms, top 300ms ${EASE}`;
}

/** Where the Lime block goes: over the label holding the checked radio. */
function measure(row: HTMLElement | null, previous: Block | null, animate: boolean): Block | null {
    const picked = row?.querySelector<HTMLElement>("input:checked")?.parentElement;
    if (!row || !picked) return null;
    const left = picked.offsetLeft;
    return {
        top: picked.offsetTop,
        left,
        right: row.clientWidth - left - picked.offsetWidth,
        height: picked.offsetHeight,
        forward: left >= (previous?.left ?? left),
        animate,
    };
}

/**
 * Pick one option. Real radio buttons underneath, so arrows and Tab work as usual.
 * Joined, the Lime block slides from the old option to the new one, front edge first.
 */
export function ChoiceChips<T extends string>({
    legend,
    options,
    value,
    onChange,
    variant = "chips",
    hideLegend = false,
    className,
}: ChoiceChipsProps<T>) {
    const name = useId();
    const joined = variant === "joined";
    const rowRef = useRef<HTMLDivElement>(null);
    const placedRef = useRef<Block | null>(null);
    const [block, setBlock] = useState<Block | null>(null);

    // a new pick slides; the very first one is simply there
    useLayoutEffect(() => {
        const next = measure(rowRef.current, placedRef.current, placedRef.current !== null);
        placedRef.current = next;
        setBlock(next);
    }, [value]);

    // a resized row (wrapping, fonts loading) moves the block without sliding
    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row || typeof ResizeObserver === "undefined") return;
        let first = true;
        const observer = new ResizeObserver(() => {
            if (first) return void (first = false);
            const next = measure(row, placedRef.current, false);
            placedRef.current = next;
            setBlock(next);
        });
        observer.observe(row);
        return () => observer.disconnect();
    }, []);

    return (
        <fieldset className={cn("min-w-0", className)}>
            <legend className={hideLegend ? "sr-only" : "mb-2 caps-label text-foreground-muted"}>{legend}</legend>
            <div
                ref={rowRef}
                className={cn(
                    "relative flex",
                    // one long box; a narrow screen scrolls it sideways rather than wrapping it
                    joined ? "w-fit max-w-full overflow-x-auto border border-line p-0.5 [scrollbar-width:none]" : "flex-wrap gap-2"
                )}
            >
                {joined && block && (
                    <span
                        aria-hidden="true"
                        className="absolute bg-primary motion-reduce:transition-none!"
                        style={{
                            top: block.top,
                            left: block.left,
                            right: block.right,
                            height: block.height,
                            transition: block.animate ? slide(block.forward) : "none",
                        }}
                    />
                )}
                {options.map((option) => (
                    <label key={option.value} className="relative shrink-0 cursor-pointer">
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                            className="peer sr-only"
                        />
                        <span
                            className={cn(
                                "flex h-9 items-center px-3 caps-label whitespace-nowrap transition-[color,background-size,border-color] duration-300",
                                "peer-checked:text-primary-foreground peer-checked:delay-100",
                                "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-foreground",
                                // hover only on the options that aren't picked, or the text turns white on Lime
                                "peer-not-checked:hover:text-foreground",
                                // joined: the Lime is the block sliding above. Chips stand apart, so a block would cross
                                // their frames: the picked one fills with Lime from the bottom instead, like a button
                                joined
                                    ? "text-foreground-muted"
                                    : cn(
                                          "border border-line text-foreground-muted peer-not-checked:hover:border-border-hover peer-checked:border-primary",
                                          "bg-[linear-gradient(var(--color-primary),var(--color-primary))] bg-bottom bg-no-repeat bg-size-[100%_0%] peer-checked:bg-size-[100%_100%] peer-checked:delay-0 ease-snap motion-reduce:transition-none"
                                      )
                            )}
                        >
                            {option.label}
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
