import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DeviceScreenProps {
    status: string;
    meta?: string;
    children?: ReactNode;
    className?: string;
}

// always dark like a real screen; the `dark` class also makes the children light up in Lime
export function DeviceScreen({ status, meta, children, className }: DeviceScreenProps) {
    return (
        <div
            className={cn(
                "dark flex flex-col gap-3 bg-well px-4.5 py-4 text-foreground",
                "shadow-[inset_0_2px_0_var(--well-edge),inset_0_0_0_1px_var(--line)]",
                className
            )}
        >
            <div className="flex min-w-0 items-center justify-between gap-4 text-xs font-extrabold uppercase tracking-[0.16em] text-accent tabular-nums">
                <span className="truncate">{status}</span>
                {meta && <span className="shrink-0">{meta}</span>}
            </div>
            {children}
        </div>
    );
}
