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
        <section aria-labelledby={id} className="flex flex-col gap-5 border-b border-line py-8 first:pt-0 last:border-b-0">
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

/** A labelled field, label above in caps like the rest of the kit. */
export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: ReactNode }) {
    return (
        <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor={htmlFor} className="caps-label text-foreground-muted">
                {label}
            </label>
            {children}
            {hint}
        </div>
    );
}
