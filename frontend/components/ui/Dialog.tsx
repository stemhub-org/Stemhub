"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export interface DialogProps {
    open: boolean;
    onClose: () => void;
    title: string;
    children: ReactNode;
    footer?: ReactNode;
    className?: string;
}

export function Dialog({ open, onClose, ...rest }: DialogProps) {
    if (!open) return null;
    return <DialogPanel onClose={onClose} {...rest} />;
}

function DialogPanel({ onClose, title, children, footer, className }: Omit<DialogProps, "open">) {
    const titleId = useId();
    // the latest onClose, so a new function from the parent doesn't re-run the effects below
    const close = useRef(onClose);
    useEffect(() => {
        close.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const returnFocus = document.activeElement as HTMLElement | null;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") close.current();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            returnFocus?.focus?.();
        };
    }, []);

    return (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/50" onMouseDown={onClose}>
            {/* centred a little above the middle, where the eye expects it; a tall dialog still scrolls */}
            <div className="flex min-h-full items-center justify-center px-4 pt-8 pb-[12vh]">
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={titleId}
                    onMouseDown={(event) => event.stopPropagation()}
                    className={cn(
                        "w-full max-w-lg border-[1.5px] border-foreground bg-background text-foreground shadow-[5px_5px_0_var(--panel-shadow)]",
                        className
                    )}
                >
                    <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-5">
                        <h2 id={titleId} className="font-display text-2xl font-extrabold uppercase lining-nums">
                            {title}
                        </h2>
                        <Button variant="icon" size="sm" className="dialog-close" aria-label="Fermer" onClick={onClose}>
                            <X size={18} aria-hidden="true" />
                        </Button>
                    </div>
                    <div className="px-6 py-5">{children}</div>
                    {footer && <div className="flex justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
                </div>
            </div>
        </div>
    );
}
