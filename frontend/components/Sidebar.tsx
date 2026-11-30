"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";
import { ClipsIcon, FadersIcon, PadsIcon, SignalIcon } from "@/components/StudioIcons";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { formatBytes } from "@/lib/format";
import { useStorageUsage } from "@/lib/queries";
import { useLogout } from "@/lib/useLogout";
import { cn } from "@/lib/utils";

const navigation = [
    { name: "Overview", href: "/dashboard", icon: PadsIcon },
    { name: "Projects", href: "/dashboard/projects", icon: ClipsIcon },
    { name: "Explore", href: "/dashboard/explore", icon: SignalIcon },
    { name: "Settings", href: "/dashboard/settings", icon: FadersIcon },
];

function isActive(href: string, pathname: string): boolean {
    if (href === "/dashboard") return pathname === "/dashboard";
    // a project page belongs to Projects
    if (href === "/dashboard/projects") return pathname.startsWith(href) || pathname.startsWith("/projects");
    return pathname.startsWith(href);
}

type SidebarProps = {
    /** called after a link is followed, e.g. to close the drawer */
    onNavigate?: () => void;
};

export default function Sidebar({ onNavigate }: SidebarProps) {
    const pathname = usePathname();
    const handleLogout = useLogout();

    return (
        <div className="flex h-full w-60 flex-col bg-background">
            <div className="flex h-16 shrink-0 items-center px-5">
                <Link
                    href="/dashboard"
                    aria-label="StemHub home"
                    onClick={onNavigate}
                    className="flex items-center gap-2.5 text-foreground"
                >
                    <BrandFigure className="h-7 w-auto" />
                    <Wordmark className="text-lg" />
                </Link>
            </div>

            <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
                <ul className="flex flex-col gap-0.5">
                    {navigation.map((item) => {
                        const active = isActive(item.href, pathname);
                        const Icon = item.icon;
                        return (
                            <li key={item.name}>
                                <Link
                                    href={item.href}
                                    onClick={onNavigate}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                        "flex h-11 items-center gap-3 px-3 caps-label transition-colors duration-150",
                                        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                                        active
                                            ? "bg-background-tertiary text-foreground"
                                            : "text-foreground-muted hover:bg-background-secondary hover:text-foreground"
                                    )}
                                >
                                    {/* Lime alone fades into white, so by day only the active icon gets a Lime square */}
                                    <span
                                        className={cn(
                                            "flex size-7 shrink-0 items-center justify-center dark:bg-transparent dark:text-primary",
                                            active ? "bg-primary text-ink" : "text-foreground"
                                        )}
                                    >
                                        <Icon />
                                    </span>
                                    <span className="flex-1">{item.name}</span>
                                    {active && <span aria-hidden="true" className="size-2 lime-marker" />}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            <div className="flex flex-col gap-2 p-3">
                {/* on phones the top bar has no room for it */}
                <ThemeSwitch className="self-start sm:hidden" />
                <SidebarStorage />
                <button
                    type="button"
                    onClick={handleLogout}
                    className="flex h-11 items-center gap-3 px-3 caps-label text-foreground-muted transition-colors duration-150 hover:bg-background-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                >
                    <span className="flex size-7 shrink-0 items-center justify-center">
                        <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    Log out
                </button>
            </div>
        </div>
    );
}

/** The real space the user's projects take (no plan or quota exists yet). */
function SidebarStorage() {
    const { data: usage } = useStorageUsage();

    return (
        <div className="flex flex-col gap-1.5 border border-line p-4">
            <p className="caps-label text-foreground-muted">Storage</p>
            <p className="text-sm font-semibold text-foreground">Free during the beta</p>
            {usage && <p className="text-xs text-foreground-muted tabular-nums">{formatBytes(usage.total_bytes)} used</p>}
        </div>
    );
}
