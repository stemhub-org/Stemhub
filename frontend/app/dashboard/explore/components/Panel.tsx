import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { ErrorState } from "@/components/ui/ErrorState";

interface PanelProps {
    title: string;
    aside?: string;
    /** controls kept in the header, so they stay usable while the list loads */
    actions?: ReactNode;
    /** the query behind the panel: its loading and error states are shown here */
    status: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
    /** what to say when the list came back empty */
    empty?: ReactNode;
    isEmpty?: boolean;
    /** the block shows example content, not real data */
    example?: boolean;
    children: ReactNode;
}

/** A bordered block with its title, that handles loading, error and empty on its own. */
export function Panel({ title, aside, actions, status, empty, isEmpty = false, example = false, children }: PanelProps) {
    return (
        <section aria-label={title} className="flex min-w-0 flex-col border border-line">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-4">
                <div className="flex items-center gap-3">
                    <h2 className="text-lg font-bold">{title}</h2>
                    {example && <Badge title="Contenu d’exemple, en attendant les vraies données">Exemple</Badge>}
                </div>
                {aside && <p className="text-sm text-foreground-muted">{aside}</p>}
                {actions && <div className="basis-full pt-2">{actions}</div>}
            </div>
            {status.isPending && <div aria-hidden="true" className="m-5 h-24 bg-foreground/[0.04]" />}
            {status.isError && (
                <div className="p-5">
                    <ErrorState title={`Impossible de charger «\u00a0${title}\u00a0»`} error={status.error} onRetry={() => void status.refetch()} />
                </div>
            )}
            {!status.isPending && !status.isError && (isEmpty ? <div className="px-5 py-6 text-sm text-foreground-muted">{empty}</div> : children)}
        </section>
    );
}
