import type { ReactNode } from "react";
import { RollingNumber } from "./RollingNumber";
import { cn } from "@/lib/utils";

export interface Stat {
    label: string;
    value: ReactNode;
    unit?: string;
    hint?: ReactNode;
    /** 0 to 1, lights the meter of the console variant */
    level?: number;
}

export interface StatGridProps {
    stats: Stat[];
    /** flat for dense pages, display for headline figures, console for the one strip that leads a page */
    variant?: "flat" | "display" | "console";
    /** narrowest a cell gets before the grid wraps */
    minCellWidth?: string;
    className?: string;
}

const METER_STEPS = 12;

const variantClasses = {
    // borders on the cells, so a half-filled last row doesn't leave an empty box
    flat: { grid: "border-l border-t border-line", cell: "border-b border-r border-line" },
    display: {
        grid: "gap-2 border border-line bg-background-secondary p-2",
        cell: "bg-well shadow-[inset_0_2px_0_var(--well-edge)]",
    },
    // -ml-px and -mt-px hide the dividers of the first column and row behind the frame
    console: {
        grid: "overflow-hidden border-[1.5px] border-foreground bg-background shadow-[5px_5px_0_var(--panel-shadow)]",
        cell: "-mt-px -ml-px border-l border-t border-line",
    },
};

export function StatGrid({ stats, variant = "flat", minCellWidth = "11rem", className }: StatGridProps) {
    const classes = variantClasses[variant];
    return (
        <dl
            className={cn("grid text-foreground", classes.grid, className)}
            style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(${minCellWidth}, 100%), 1fr))` }}
        >
            {stats.map((stat) =>
                variant === "console" ? (
                    <ConsoleCell key={stat.label} stat={stat} className={classes.cell} />
                ) : (
                    <div key={stat.label} className={cn("flex min-w-0 flex-col gap-3 p-5 [container-type:inline-size]", classes.cell)}>
                        <dt className="caps-label truncate text-foreground-muted">{stat.label}</dt>
                        <Figure stat={stat} />
                        {stat.hint && <dd className="text-sm text-foreground-muted">{stat.hint}</dd>}
                    </div>
                )
            )}
        </dl>
    );
}

function Figure({ stat, className }: { stat: Stat; className?: string }) {
    return (
        <dd className={cn("flex min-w-0 items-baseline gap-1.5", className)}>
            <span className="whitespace-nowrap font-display font-extrabold lining-nums leading-none tracking-[-0.02em] text-[min(var(--text-figure),20cqi)]">
                {typeof stat.value === "number" || typeof stat.value === "string" ? <RollingNumber value={stat.value} /> : stat.value}
            </span>
            {stat.unit && <span className="caps-label text-foreground-muted">{stat.unit}</span>}
        </dd>
    );
}

/** A mixer channel: a level meter beside the figure, the name on a strip below like a console's scribble strip. */
function ConsoleCell({ stat, className }: { stat: Stat; className: string }) {
    const lit = Math.round(Math.min(1, Math.max(0, stat.level ?? 0)) * METER_STEPS);
    return (
        <div className={cn("grid min-w-0 grid-cols-[auto_minmax(0,1fr)] content-end gap-x-4 gap-y-2 p-4 [container-type:inline-size]", className)}>
            {/* a definition list wants the term first, the grid moves the strip to the bottom */}
            <dt className="col-span-2 row-start-3 mt-2 truncate bg-foreground px-2.5 py-1.5 caps-label text-background">{stat.label}</dt>
            <dd aria-hidden="true" className="row-span-2 row-start-1 flex flex-col gap-0.5 self-end pl-1">
                {Array.from({ length: METER_STEPS }, (_, step) => (
                    <span key={step} className={cn("h-1.5 w-2.5", METER_STEPS - step <= lit ? "lime-marker" : "bg-foreground/[0.08]")} />
                ))}
            </dd>
            <Figure stat={stat} className="col-start-2 row-start-1 self-end" />
            {stat.hint && <dd className="col-start-2 row-start-2 truncate text-sm text-foreground-muted">{stat.hint}</dd>}
        </div>
    );
}
