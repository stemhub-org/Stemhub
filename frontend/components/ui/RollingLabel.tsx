import { cn } from "@/lib/utils";

/**
 * A label that rolls up like a mechanical counter and comes back bright: kept rolled while
 * `rolled` (the open page or tab), and rolled under the pointer of its parent `group` otherwise.
 */
export function RollingLabel({ text, rolled, className }: { text: string; rolled: boolean; className?: string }) {
    const roll = cn(
        "block transition-transform duration-500 ease-snap motion-reduce:transition-none",
        rolled ? "-translate-y-full" : "group-hover:-translate-y-full"
    );
    return (
        <span className={cn("relative block h-4 overflow-hidden leading-4", className)}>
            <span className={roll}>{text}</span>
            <span aria-hidden="true" className={cn("absolute inset-x-0 top-full text-foreground", roll)}>
                {text}
            </span>
        </span>
    );
}
