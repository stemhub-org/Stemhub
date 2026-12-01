import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Stat {
    label: string;
    value: ReactNode;
    unit?: string;
    hint?: ReactNode;
}

export interface StatGridProps {
    stats: Stat[];
    /** flat for dense pages, display for headline figures */
    variant?: "flat" | "display";
    /** narrowest a cell gets before the grid wraps */
    minCellWidth?: string;
    className?: string;
}

const variantClasses = {
    // borders on the cells, so a half-filled last row doesn't leave an empty box
    flat: { grid: "border-l border-t border-line", cell: "border-b border-r border-line" },
    display: {
        grid: "gap-2 border border-line bg-background-secondary p-2",
        cell: "bg-well shadow-[inset_0_2px_0_var(--well-edge)]",
    },
};

export function StatGrid({ stats, variant = "flat", minCellWidth = "11rem", className }: StatGridProps) {
    const classes = variantClasses[variant];
    return (
        <dl
            className={cn("grid text-foreground", classes.grid, className)}
            style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(${minCellWidth}, 100%), 1fr))` }}
        >
            {stats.map((stat) => (
                <div key={stat.label} className={cn("flex min-w-0 flex-col gap-3 p-5 [container-type:inline-size]", classes.cell)}>
                    <dt className="caps-label truncate text-foreground-muted">{stat.label}</dt>
                    <dd className="flex min-w-0 items-baseline gap-1.5">
                        <span className="whitespace-nowrap font-display font-extrabold lining-nums leading-none tracking-[-0.02em] text-[min(var(--text-figure),20cqi)]">
                            {stat.value}
                        </span>
                        {stat.unit && <span className="caps-label text-foreground-muted">{stat.unit}</span>}
                    </dd>
                    {stat.hint && <dd className="text-sm text-foreground-muted">{stat.hint}</dd>}
                </div>
            ))}
        </dl>
    );
}
