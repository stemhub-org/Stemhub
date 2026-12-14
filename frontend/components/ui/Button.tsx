"use client";

import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "remove" | "icon";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    icon?: ReactNode;
    /** a square button holding just an icon, in any variant */
    square?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
    primary: "border-[1.5px] border-ink bg-primary text-primary-foreground",
    // Lime rises from the bottom under the pointer, as on the landing page; the frame stays Ink on Paper and turns Lime on Ink
    secondary: cn(
        "border border-foreground text-foreground hover:text-primary-foreground dark:hover:border-primary",
        "bg-[linear-gradient(var(--color-primary),var(--color-primary))] bg-bottom bg-no-repeat bg-size-[100%_0%] hover:bg-size-[100%_100%]"
    ),
    ghost: "text-foreground hover:bg-foreground/5",
    danger: "text-signal-text hover:bg-signal hover:text-ink",
    // calm in a list of people or files, Signal only once the pointer is on it
    remove: "text-foreground hover:bg-signal hover:text-ink",
    icon: "text-foreground-muted hover:text-foreground hover:bg-foreground/5",
};

// primary is a key: brushed, it sinks halfway onto its hard shadow; pressed, all the way
const pressClasses = {
    key: cn(
        "shadow-[4px_4px_0_var(--key-shadow)] hover:not-disabled:translate-x-0.5 hover:not-disabled:translate-y-0.5 hover:not-disabled:shadow-[2px_2px_0_var(--key-shadow)]",
        "active:translate-x-1 active:translate-y-1 active:shadow-none disabled:shadow-none"
    ),
    flat: "active:translate-y-px",
};

const sizeClasses: Record<ButtonSize, string> = {
    sm: "h-9 px-3",
    md: "h-11 px-4",
    lg: "h-12 px-6",
};

const iconSizeClasses: Record<ButtonSize, string> = {
    sm: "h-9 w-9",
    md: "h-11 w-11",
    lg: "h-12 w-12",
};

/** The button look, for links that act as buttons. */
export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", square = false): string {
    return cn(
        "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap caps-label",
        "transition-[color,background-color,background-size,border-color,translate,box-shadow] duration-500 ease-snap active:duration-75 motion-reduce:transition-none",
        variant === "primary" ? cn("group/key", pressClasses.key) : pressClasses.flat,
        "relative focus-corners",
        variantClasses[variant],
        variant === "icon" || square ? iconSizeClasses[size] : sizeClasses[size]
    );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    ({ variant = "primary", size = "md", loading = false, icon, square = false, disabled, className, children, ...rest }, ref) => {
        return (
            <button
                ref={ref}
                disabled={disabled || loading}
                aria-busy={loading || undefined}
                className={cn(
                    buttonClasses(variant, size, square),
                    "disabled:cursor-not-allowed",
                    !loading && "disabled:opacity-40",
                    className
                )}
                {...rest}
            >
                {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : icon}
                {variant === "primary" && typeof children === "string" ? <RollingText text={children} /> : children}
            </button>
        );
    }
);

Button.displayName = "Button";

/** The key's label rolls up one notch while the key is brushed, like a mechanical counter. */
export function RollingText({ text, className }: { text: string; className?: string }) {
    const roll = "block transition-transform duration-500 ease-snap group-enabled/key:group-hover/key:-translate-y-full motion-reduce:transition-none";
    return (
        <span className={cn("relative block h-[1.2em] overflow-hidden leading-[1.2em]", className)}>
            <span className={roll}>{text}</span>
            <span aria-hidden="true" className={cn("absolute inset-x-0 top-full", roll)}>
                {text}
            </span>
        </span>
    );
}
