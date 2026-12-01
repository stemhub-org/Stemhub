"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Finder } from "@/components/Finder";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import { cn } from "@/lib/utils";

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Sidebar, top bar and finder shared by every signed-in page. */
export function AppShell({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [finderOpen, setFinderOpen] = useState(false);
    const [drawerPath, setDrawerPath] = useState(pathname);

    // the drawer closes when the page changes
    if (drawerPath !== pathname) {
        setDrawerPath(pathname);
        setDrawerOpen(false);
    }

    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            const commandK = event.key === "k" && (event.metaKey || event.ctrlKey);
            const slash = event.key === "/" && !isTyping(event.target);
            if (commandK || slash) {
                event.preventDefault();
                setFinderOpen(true);
            } else if (event.key === "Escape") {
                setDrawerOpen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    return (
        <div className="flex h-screen overflow-hidden bg-background text-foreground">
            <aside className="hidden shrink-0 border-r border-line lg:block">
                <Sidebar />
            </aside>

            <div
                aria-hidden="true"
                onClick={() => setDrawerOpen(false)}
                className={cn(
                    "fixed inset-0 z-40 bg-ink/50 transition-opacity duration-200 lg:hidden",
                    drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
                )}
            />
            <aside
                aria-label="Menu"
                inert={!drawerOpen}
                className={cn(
                    "fixed inset-y-0 left-0 z-50 border-r border-line transition-transform duration-200 ease-out lg:hidden",
                    drawerOpen ? "translate-x-0" : "-translate-x-full"
                )}
            >
                <Sidebar onNavigate={() => setDrawerOpen(false)} />
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <TopNav onOpenMenu={() => setDrawerOpen(true)} onOpenFinder={() => setFinderOpen(true)} />
                <main className="relative flex-1 overflow-y-auto">{children}</main>
            </div>

            <Finder open={finderOpen} onClose={() => setFinderOpen(false)} />
        </div>
    );
}
