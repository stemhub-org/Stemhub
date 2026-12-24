import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface BlockProps {
    title: string;
    aside?: string;
    danger?: boolean;
    children: ReactNode;
}

/** One part of a settings tab: a title, a line saying what it's for, then its fields. */
export function Block({ title, aside, danger = false, children }: BlockProps) {
    const id = useId();
    return (
        <section aria-labelledby={id} data-danger={danger} className="preference-panel">
            <div className="flex flex-col gap-1">
                <h2 id={id} className={cn("text-lg font-bold", danger && "text-signal-text")}>
                    {title}
                </h2>
                {aside && <p className="max-w-xl text-sm text-balance text-foreground-muted">{aside}</p>}
            </div>
            {children}
        </section>
    );
}
