import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DevicePanelProps {
    label: string;
    /** e.g. "SH-01 · FL BRIDGE" */
    serial?: string;
    children: ReactNode;
    className?: string;
}

const screws = ["left-1.5 top-1.5", "right-1.5 top-1.5", "bottom-1.5 left-1.5", "bottom-1.5 right-1.5"];

// one or two per page at most, or it loses its effect
export function DevicePanel({ label, serial, children, className }: DevicePanelProps) {
    return (
        <div
            role="group"
            aria-label={label}
            className={cn(
                "relative flex flex-col gap-3.5 border-[1.5px] border-foreground bg-background-secondary px-6 py-5",
                "shadow-[5px_5px_0_var(--panel-shadow)]",
                className
            )}
        >
            {screws.map((position) => (
                <span
                    key={position}
                    aria-hidden="true"
                    className={cn("absolute size-[7px] rounded-full border border-border-hover", position)}
                />
            ))}
            <div className="flex min-w-0 justify-between gap-4 caps-label text-foreground-muted">
                <span className="truncate">{label}</span>
                {serial && <span className="shrink-0">{serial}</span>}
            </div>
            {children}
        </div>
    );
}
