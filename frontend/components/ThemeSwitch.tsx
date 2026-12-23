"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/useHydrated";

export function ThemeSwitch() {
    const { resolvedTheme, setTheme } = useTheme();
    const ready = useHydrated();
    const dark = ready && resolvedTheme === "dark";
    const next = dark ? "light" : "dark";

    const Icon = dark ? Sun : Moon;
    return (
        <button
            type="button"
            className="theme-icon"
            role="switch"
            aria-label="Mode sombre"
            aria-checked={dark}
            disabled={!ready}
            title={dark ? "Passer en mode clair" : "Passer en mode sombre"}
            onClick={() => setTheme(next)}
        >
            <Icon key={next} size={18} strokeWidth={1.65} aria-hidden="true" />
        </button>
    );
}
