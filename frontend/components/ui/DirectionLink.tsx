import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const arrowMove = "shrink-0 transition-transform duration-500 ease-snap motion-reduce:transition-none";

/**
 * "All projects →", "← All proposals": grey at rest, then the arrow steps forward and a line
 * draws under the words (Lime at night, Ink by day). The line leaves the way it went.
 */
export function DirectionLink({
    href,
    back = false,
    className,
    children,
}: {
    href: string;
    back?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <Link
            href={href}
            className={cn(
                "group/direction relative flex w-fit focus-corners items-center gap-1.5 caps-label text-foreground-muted",
                "transition-colors duration-500 ease-snap hover:text-foreground dark:hover:text-accent motion-reduce:transition-none",
                "after:absolute after:inset-x-0 after:-bottom-1 after:h-px after:origin-right after:scale-x-0 after:bg-current",
                "after:transition-transform after:duration-500 after:ease-snap hover:after:origin-left hover:after:scale-x-100 motion-reduce:after:transition-none",
                className
            )}
        >
            {back && <ArrowLeft size={12} aria-hidden="true" className={cn(arrowMove, "group-hover/direction:-translate-x-1")} />}
            {children}
            {!back && <ArrowRight size={12} aria-hidden="true" className={cn(arrowMove, "group-hover/direction:translate-x-1")} />}
        </Link>
    );
}
