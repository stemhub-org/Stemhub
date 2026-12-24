"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { fieldClasses } from "./fieldClasses";

export interface SelectOption<T extends string> {
    value: T;
    label: string;
    /** one short line under the label, e.g. what a role can do */
    hint?: string;
}

export interface SelectProps<T extends string> {
    label: string;
    hideLabel?: boolean;
    options: readonly SelectOption<T>[];
    /** empty while nothing is picked */
    value: T | "";
    onChange: (value: T) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

/**
 * A dropdown drawn in the kit, because the browser's own menu can't be styled.
 * Works like a native one from the keyboard: arrows, Enter, Escape, typing a letter.
 */
export function Select<T extends string>({
    label,
    hideLabel = false,
    options,
    value,
    onChange,
    placeholder = "Choisir…",
    disabled = false,
    className,
}: SelectProps<T>) {
    const id = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const selected = options.find((option) => option.value === value);

    useEffect(() => {
        if (!open) return;
        const closeOnOutsideClick = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, [open]);

    const openAt = (index: number) => {
        setActive(Math.max(0, index));
        setOpen(true);
    };

    const pick = (index: number) => {
        onChange(options[index].value);
        setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const current = options.findIndex((option) => option.value === value);
        if (!open) {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
                event.preventDefault();
                openAt(current);
            }
            return;
        }
        const moves: Record<string, number> = {
            ArrowDown: Math.min(options.length - 1, active + 1),
            ArrowUp: Math.max(0, active - 1),
            Home: 0,
            End: options.length - 1,
        };
        if (event.key in moves) {
            event.preventDefault();
            setActive(moves[event.key]);
        } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            pick(active);
        } else if (event.key === "Escape") {
            // inside a dialog, Escape closes the list, not the dialog
            event.stopPropagation();
            setOpen(false);
        } else if (event.key === "Tab") {
            setOpen(false);
        } else if (event.key.length === 1) {
            const next = options.findIndex((option) => option.label.toLowerCase().startsWith(event.key.toLowerCase()));
            if (next !== -1) setActive(next);
        }
    };

    return (
        <div ref={rootRef} className={cn("relative flex min-w-0 flex-col gap-2", className)}>
            <span id={`${id}-label`} className={hideLabel ? "sr-only" : "caps-label text-foreground-muted"}>
                {label}
            </span>
            <button
                type="button"
                role="combobox"
                aria-labelledby={`${id}-label`}
                aria-controls={`${id}-list`}
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-activedescendant={open ? `${id}-option-${active}` : undefined}
                disabled={disabled}
                onClick={() => (open ? setOpen(false) : openAt(options.findIndex((option) => option.value === value)))}
                onKeyDown={onKeyDown}
                className={cn(
                    fieldClasses(false),
                    "flex h-11 items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50",
                    open && "border-foreground",
                )}
            >
                <span className={cn("min-w-0 flex-1 truncate", !selected && "text-foreground-muted")}>
                    {selected?.label ?? placeholder}
                </span>
                <ChevronDown size={16} aria-hidden="true" className={cn("shrink-0 transition-transform duration-150", open && "rotate-180")} />
            </button>
            {open && (
                <ul
                    id={`${id}-list`}
                    role="listbox"
                    aria-labelledby={`${id}-label`}
                    className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto border-[1.5px] border-foreground bg-background"
                >
                    {options.map((option, index) => {
                        const isSelected = option.value === value;
                        return (
                            <li
                                key={option.value}
                                id={`${id}-option-${index}`}
                                role="option"
                                aria-selected={isSelected}
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseEnter={() => setActive(index)}
                                onClick={() => pick(index)}
                                className={cn(
                                    "flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm",
                                    index === active && "bg-foreground/[0.06]",
                                )}
                            >
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className={cn("truncate", isSelected && "font-bold")}>{option.label}</span>
                                    {option.hint && <span className="text-xs text-foreground-muted">{option.hint}</span>}
                                </span>
                                {isSelected && <Check size={16} aria-hidden="true" className="shrink-0" />}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
