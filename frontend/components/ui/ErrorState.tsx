"use client";

import { RotateCw } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { StatusLed } from "./StatusLed";

export interface ErrorStateProps {
    error: unknown;
    /** Shows a "Réessayer" button when set, e.g. a query's `refetch`. */
    onRetry?: () => void;
    title?: string;
    className?: string;
}

export function ErrorState({ error, onRetry, title = "Chargement impossible", className }: ErrorStateProps) {
    return (
        <div
            role="alert"
            className={cn("flex flex-col items-start gap-3 border border-line p-6", className)}
        >
            <StatusLed status="failed" label="Erreur" />
            <p className="text-lg font-bold">{title}</p>
            <p className="max-w-md text-sm text-foreground-muted">{errorMessage(error)}</p>
            {onRetry && (
                <Button variant="secondary" size="sm" icon={<RotateCw size={14} aria-hidden="true" />} onClick={onRetry}>
                    Réessayer
                </Button>
            )}
        </div>
    );
}
