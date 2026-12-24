"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

// the theme script runs from the server HTML (no flash); on the client it's marked as data so React 19 doesn't complain
const scriptProps = typeof window === "undefined" ? undefined : ({ type: "application/json" } as const)

export function ThemeProvider({
    children,
    ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
    return (
        <NextThemesProvider {...props} scriptProps={scriptProps}>
            {children}
        </NextThemesProvider>
    )
}
