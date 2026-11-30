import type { ReactNode } from "react";

export interface FieldProps {
    label: string;
    htmlFor: string;
    children: ReactNode;
    hint?: ReactNode;
    /** shown under the field; give the input `aria-describedby={`${htmlFor}-error`}` so it's read out */
    error?: string | null;
}

/** A labelled field, label above in caps like the rest of the kit, its error right under it. */
export function Field({ label, htmlFor, children, hint, error }: FieldProps) {
    return (
        <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor={htmlFor} className="caps-label text-foreground-muted">
                {label}
            </label>
            {children}
            {hint}
            {error && (
                <p id={`${htmlFor}-error`} role="alert" className="text-sm text-signal-text">
                    {error}
                </p>
            )}
        </div>
    );
}
