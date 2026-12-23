"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./studio.css";
import "./stage.css";
import "./motion.css";
import "./preferences.css";
import "./project.css";
import { MotionConfig } from "framer-motion";
import { Finder } from "@/components/Finder";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import { X } from "lucide-react";

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function AppShell({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const drawer = useRef<HTMLDialogElement>(null);
    const [finderOpen, setFinderOpen] = useState(false);
    useEffect(() => {
        drawer.current?.close?.();
    }, [pathname]);
    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            const commandK = event.key === "k" && (event.metaKey || event.ctrlKey);
            const slash = event.key === "/" && !isTyping(event.target);
            if (commandK || slash) {
                event.preventDefault();
                drawer.current?.close?.();
                setFinderOpen(true);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);
    return (
        <MotionConfig reducedMotion="user">
            <div className="studio flex h-dvh flex-col overflow-hidden bg-background text-foreground">
                <TopNav onOpenMenu={() => drawer.current?.showModal()} onOpenFinder={() => setFinderOpen(true)} />
                <main className="relative flex-1 overflow-y-auto" key={pathname}>
                    {children}
                </main>
                <dialog
                    ref={drawer}
                    className="studio-drawer"
                    aria-label="Menu"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) drawer.current?.close();
                    }}
                >
                    <button className="close-drawer" aria-label="Fermer le menu" onClick={() => drawer.current?.close()}>
                        <X size={17} />
                    </button>
                    <Sidebar onNavigate={() => drawer.current?.close()} />
                </dialog>
                <Finder open={finderOpen} onClose={() => setFinderOpen(false)} />
            </div>
        </MotionConfig>
    );
}
