"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { NavBar } from "@/components/NavBar";
import { shortcutTarget } from "@/lib/navigation";
import { useFoldOnScroll } from "@/lib/useFoldOnScroll";

/** The floating bar over every signed-in page, and the keys 1 to 4 that switch pages. */
export function AppShell({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const mainRef = useRef<HTMLElement>(null);
    const folded = useFoldOnScroll(mainRef);

    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            const href = shortcutTarget(event, pathname);
            if (!href || href === pathname) return;
            event.preventDefault();
            router.push(href);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [pathname, router]);

    return (
        <div className="relative h-screen bg-background text-foreground">
            <NavBar folded={folded} />
            {/* the bar floats over the page, so the page starts below it. The scrollbar's room is kept on
                both sides at all times: a short page doesn't jump sideways and stays centred under the bar */}
            <main ref={mainRef} className="h-full overflow-y-auto pt-20 [scrollbar-gutter:stable_both-edges]">
                {children}
            </main>
        </div>
    );
}
