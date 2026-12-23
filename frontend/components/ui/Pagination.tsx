import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export interface PaginationProps {
    /** zero-based */
    page: number;
    /** false on the last page */
    hasNext: boolean;
    /** shown as "Page 2 / 6" when known */
    pageCount?: number;
    onChange: (page: number) => void;
    className?: string;
}

/** Previous and next around the page number, for lists the API sends a page at a time. */
export function Pagination({ page, hasNext, pageCount, onChange, className }: PaginationProps) {
    if (page === 0 && !hasNext) return null;
    return (
        <nav aria-label="Pagination" className={cn("flex items-center justify-between gap-4", className)}>
            <Button
                variant="ghost"
                size="sm"
                icon={<ArrowLeft size={14} aria-hidden="true" />}
                disabled={page === 0}
                onClick={() => onChange(page - 1)}
            >
                Précédent
            </Button>
            <p aria-current="page" className="caps-label tabular-nums text-foreground-muted">
                Page {page + 1}
                {pageCount !== undefined && ` / ${pageCount}`}
            </p>
            <Button variant="ghost" size="sm" disabled={!hasNext} onClick={() => onChange(page + 1)}>
                Suivant
                <ArrowRight size={14} aria-hidden="true" />
            </Button>
        </nav>
    );
}
