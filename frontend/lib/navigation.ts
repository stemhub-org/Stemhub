import type { ComponentType } from "react";
import { ClipsIcon, FadersIcon, PadsIcon, PeopleIcon, SignalIcon } from "@/components/StudioIcons";

export type NavItem = { name: string; href: string; icon: ComponentType<{ size?: number; className?: string }> };

export const APP_PAGES: NavItem[] = [
    { name: "Accueil", href: "/dashboard", icon: PadsIcon },
    { name: "Projets", href: "/dashboard/projects", icon: ClipsIcon },
    { name: "Explorer", href: "/dashboard/explore", icon: SignalIcon },
    { name: "Réglages", href: "/dashboard/settings", icon: FadersIcon },
];

export const ADMIN_PAGES: NavItem[] = [
    { name: "Plateforme", href: "/admin", icon: PadsIcon },
    { name: "Utilisateurs", href: "/admin/users", icon: PeopleIcon },
];

export function pagesFor(pathname: string): NavItem[] {
    return pathname.startsWith("/admin") ? ADMIN_PAGES : APP_PAGES;
}

export function isActive(href: string, pathname: string): boolean {
    if (href === "/dashboard" || href === "/admin") return pathname === href;
    // a project page belongs to Projects
    if (href === "/dashboard/projects") return pathname.startsWith(href) || pathname.startsWith("/projects");
    return pathname.startsWith(href);
}

/** The page the bar's screen shows; the profile has no tab of its own. */
export function currentPageName(pathname: string): string {
    if (pathname.startsWith("/dashboard/profile")) return "Profil";
    return pagesFor(pathname).find((page) => isActive(page.href, pathname))?.name ?? "StemHub";
}

/** Keys 1 to 4 open the pages, like the window keys of a DAW; never while typing. */
export function shortcutTarget(event: KeyboardEvent, pathname: string): string | null {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return null;
    const index = Number(event.key) - 1;
    if (!Number.isInteger(index)) return null;
    return pagesFor(pathname)[index]?.href ?? null;
}
