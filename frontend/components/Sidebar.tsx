"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProjectPrint } from "./ProjectPrint";
import { ArrowLeft, LayoutGrid, FolderClosed, Compass, Settings2, UserRound } from "lucide-react";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";
import { ExitIcon, KeyIcon, PadsIcon, PeopleIcon } from "@/components/StudioIcons";
import { formatBytes } from "@/lib/format";
import { useCurrentUser, useProjects, useStorageUsage } from "@/lib/queries";
import { useLogout } from "@/lib/useLogout";
import { cn } from "@/lib/utils";

export const navigation = [
    { name: "Overview", href: "/dashboard", icon: LayoutGrid },
    { name: "Projects", href: "/dashboard/projects", icon: FolderClosed },
    { name: "Explore", href: "/dashboard/explore", icon: Compass },
    { name: "Profile", href: "/dashboard/profile", icon: UserRound },
    { name: "Settings", href: "/dashboard/settings", icon: Settings2 },
];

export const adminNavigation = [
    { name: "Platform", href: "/admin", icon: PadsIcon },
    { name: "Users", href: "/admin/users", icon: PeopleIcon },
];

const rowClasses =
    "flex h-11 items-center gap-3 px-3 text-nav font-bold uppercase text-foreground-muted transition-colors duration-150 hover:bg-background-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";
// Back to app and Log out lead out of the page: their text lights up Lime at night, like the arrow links
const exitClasses = `${rowClasses} dark:hover:text-accent`;

export function isActive(href: string, pathname: string): boolean {
    if (href === "/dashboard" || href === "/admin") return pathname === href;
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
    const { data: user } = useCurrentUser();
    const inAdmin = pathname.startsWith("/admin");
    const items = inAdmin ? adminNavigation : navigation;

    return (
        <div className="studio-side flex h-full w-60 flex-col bg-background">
            <div className="flex h-16 shrink-0 items-center px-5">
                <Link href="/dashboard" aria-label="StemHub home" onClick={onNavigate} className="flex items-center gap-2.5 text-foreground">
                    <BrandFigure className="h-6 w-auto" />
                    <Wordmark className="text-[15px] max-sm:text-[12px]" />
                </Link>
            </div>

            <nav aria-label={inAdmin ? "Admin" : "Main"} className="flex-1 overflow-y-auto px-3 py-4">
                {!inAdmin && <p className="side-label">Workspace</p>}
                {inAdmin && <p className="px-3 pb-3 caps-label text-foreground-muted">Admin</p>}
                <ul className="flex flex-col gap-0.5">
                    {items.map((item) => {
                        const active = isActive(item.href, pathname);
                        const Icon = item.icon;
                        return (
                            <li key={item.name}>
                                <Link
                                    aria-label={item.name}
                                    title={item.name}
                                    href={item.href}
                                    onClick={onNavigate}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                        "flex h-11 items-center gap-3 px-3 text-nav font-bold uppercase transition-colors duration-150",
                                        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                                        active
                                            ? "bg-background-tertiary text-foreground"
                                            : "text-foreground-muted hover:bg-background-secondary hover:text-foreground",
                                    )}
                                >
                                    {/* Lime alone fades into white, so by day only the active icon gets a Lime square */}
                                    <span
                                        className={cn(
                                            "flex size-7 shrink-0 items-center justify-center dark:bg-transparent dark:text-primary",
                                            active ? "bg-primary text-ink" : "text-foreground",
                                        )}
                                    >
                                        <Icon size={17} strokeWidth={1.7} />
                                    </span>
                                    <span className="flex-1">{item.name}</span>
                                    {active && <span aria-hidden="true" className="size-2 lime-marker" />}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
                {!inAdmin && <Shortcuts onNavigate={onNavigate} />}
            </nav>

            <div className="flex flex-col gap-2 p-3">
                {inAdmin ? (
                    <Link href="/dashboard" onClick={onNavigate} aria-label="Back to app" title="Back to app" className={exitClasses}>
                        <span className="flex size-7 shrink-0 items-center justify-center">
                            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        Back to app
                    </Link>
                ) : (
                    <>
                        {user?.is_admin && (
                            <Link href="/admin" onClick={onNavigate} aria-label="Admin" title="Admin" className={rowClasses}>
                                <span className="flex size-7 shrink-0 items-center justify-center text-foreground dark:text-primary">
                                    <KeyIcon />
                                </span>
                                Admin
                            </Link>
                        )}
                        <SidebarStorage />
                    </>
                )}
                <button type="button" aria-label="Log out" title="Log out" onClick={handleLogout} className={exitClasses}>
                    <span className="flex size-7 shrink-0 items-center justify-center text-foreground dark:text-primary">
                        <ExitIcon />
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

function Shortcuts({ onNavigate }: SidebarProps) {
    const { data } = useProjects();
    if (!Array.isArray(data) || !data.length) return null;
    return (
        <div className="shortcuts">
            <p className="side-label">Quick access</p>
            {[...data]
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .slice(0, 4)
                .map((p) => (
                    <Link key={p.id} onClick={onNavigate} href={"/projects?id=" + p.id}>
                        <ProjectPrint id={p.id} />
                        <span className="truncate">{p.name}</span>
                    </Link>
                ))}
        </div>
    );
}
