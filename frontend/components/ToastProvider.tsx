"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastVariant = "success" | "error";

interface ToastItem {
    id: number;
    message: string;
    variant: ToastVariant;
}

interface ToastContextValue {
    success: (message: string) => void;
    error: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const AUTO_DISMISS_MS = 4000;

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const nextId = useRef(0);
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

    const dismiss = useCallback((id: number) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        const timer = timers.current.get(id);
        if (timer) {
            clearTimeout(timer);
            timers.current.delete(id);
        }
    }, []);

    const push = useCallback((message: string, variant: ToastVariant) => {
        const id = nextId.current++;
        setToasts((prev) => [...prev, { id, message, variant }]);
        timers.current.set(id, setTimeout(() => dismiss(id), AUTO_DISMISS_MS));
    }, [dismiss]);

    const value = useMemo<ToastContextValue>(() => ({
        success: (message: string) => push(message, "success"),
        error: (message: string) => push(message, "error"),
    }), [push]);

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="toasts pointer-events-none fixed right-6 bottom-6 z-[100] flex w-full max-w-sm flex-col gap-2">
                <AnimatePresence>
                    {toasts.map((t) => (
                        <motion.div
                            key={t.id}
                            role={t.variant === "error" ? "alert" : "status"}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.15 }}
                            className="pointer-events-auto flex items-start gap-3 border-[1.5px] border-foreground bg-background p-4"
                        >
                            <span
                                aria-hidden="true"
                                className={cn("mt-1.5 size-2 shrink-0 rounded-full", t.variant === "success" ? "bg-lime" : "bg-signal")}
                            />
                            <p className="flex-1 text-sm text-foreground">{t.message}</p>
                            <button
                                type="button"
                                onClick={() => dismiss(t.id)}
                                aria-label="Fermer"
                                className="text-foreground-muted transition-colors hover:text-foreground"
                            >
                                <X size={16} aria-hidden="true" />
                            </button>
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </ToastContext.Provider>
    );
}

export function useToast(): ToastContextValue {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error("useToast must be used within a ToastProvider");
    return ctx;
}
