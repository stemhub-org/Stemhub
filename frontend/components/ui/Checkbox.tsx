"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
    label: ReactNode;
}

/** A square box drawn in the kit, around a real checkbox so the keyboard and forms behave as usual. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(({ label, className, ...rest }, ref) => {
    return (
        <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm text-foreground-muted", className)}>
            <input
                ref={ref}
                type="checkbox"
                className={cn(
                    "peer mt-0.5 size-4 shrink-0 cursor-pointer appearance-none border-[1.5px] border-foreground bg-background",
                    "checked:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
                )}
                {...rest}
            />
            {/* the tick sits over the box; the input underneath keeps the state */}
            <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="pointer-events-none mt-0.5 -ml-[1.625rem] size-4 shrink-0 text-background opacity-0 peer-checked:opacity-100"
            >
                <path d="M4 8.5l2.5 2.5L12 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
            </svg>
            <span>{label}</span>
        </label>
    );
});

Checkbox.displayName = "Checkbox";
