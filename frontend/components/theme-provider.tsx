"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { ThemeProvider as NextThemesProvider } from "next-themes"

// the theme script runs from the server HTML (no flash); on the client it's marked as data so React 19 doesn't complain
const scriptProps = typeof window === "undefined" ? undefined : ({ type: "application/json" } as const)

// sign-in pages have one look: a dark studio panel beside a form on Paper, whatever theme the user picked
const LIGHT_ONLY = ["/login", "/register", "/forgot-password", "/reset-password", "/auth/callback", "/auth/app"]

export function ThemeProvider({
    children,
    ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
    const pathname = usePathname()
    const forcedTheme = LIGHT_ONLY.includes(pathname) ? "light" : undefined
    return (
        <NextThemesProvider {...props} forcedTheme={forcedTheme} scriptProps={scriptProps}>
            {children}
        </NextThemesProvider>
    )
}
