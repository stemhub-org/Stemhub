"use client";

import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/useHydrated";
import { cn } from "@/lib/utils";

const positions = [
    { value: "dark", label: "Night" },
    { value: "light", label: "Day" },
] as const;

export function ThemeSwitch({ className }: { className?: string }) {
    const { resolvedTheme, setTheme } = useTheme();
    // the server doesn't know the theme, so nothing is selected until hydration
    const hydrated = useHydrated();
    const current = hydrated ? resolvedTheme : undefined;

    return (
        <div role="group" aria-label="Theme" className={cn("flex border border-line p-0.5", className)}>
            {positions.map(({ value, label }) => {
                const selected = current === value;
                return (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setTheme(value)}
                        className={cn(
                            "h-8 px-2.5 caps-label transition-colors duration-150",
                            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground",
                            selected ? "bg-primary text-primary-foreground" : "text-foreground-muted hover:text-foreground"
                        )}
                    >
                        {label}
                    </button>
                );
            })}
        </div>
    );
}
