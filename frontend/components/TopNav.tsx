"use client";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Menu, Search, ChevronDown } from "lucide-react";
import { Selection } from "./StudioMotion";
import { LayoutGroup } from "framer-motion";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";
import { ProjectBreadcrumb } from "@/components/ProjectBreadcrumb";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { Avatar } from "@/components/ui/Avatar";
import { useCurrentUser } from "@/lib/queries";
import { navigation, adminNavigation, isActive } from "./Sidebar";

function StudioLinks() {
    const pathname = usePathname();
    const admin = pathname.startsWith("/admin");

    return (
        <LayoutGroup>
            <nav className="studio-links" aria-label="Workspace">
                {(admin ? adminNavigation : navigation).map(({ name, href }) => {
                    const active = isActive(href, pathname);
                    return (
                        <Link key={href} href={href} aria-current={active ? "page" : undefined}>
                            {name}
                            {active && <Selection group="workspace" line />}
                        </Link>
                    );
                })}
                {admin && <Link href="/dashboard">Back to app</Link>}
            </nav>
        </LayoutGroup>
    );
}
type TopNavProps = { onOpenMenu?: () => void; onOpenFinder?: () => void };
export default function TopNav({ onOpenMenu, onOpenFinder }: TopNavProps) {
    const { data: user } = useCurrentUser();
    const username = user?.username || "Producer";
    return (
        <>
            <header className="mast">
                <div className="mast-inner">
                    <Link href="/dashboard" aria-label="StemHub home" className="mast-logo">
                        <BrandFigure className="h-6 w-auto" />
                        <Wordmark className="text-[15px] max-sm:text-[12px]" />
                    </Link>
                    <StudioLinks />
                    <div className="mast-actions">
                        <button
                            type="button"
                            aria-label="Find a project or a page"
                            title="Find a project or a page (Ctrl + K)"
                            className="finder-key"
                            onClick={onOpenFinder}
                        >
                            <Search size={17} />
                            <kbd>/</kbd>
                        </button>
                        <ThemeSwitch />
                        <Link href="/dashboard/profile" aria-label="Open profile" title={username}>
                            <span className="sr-only">
                                <span>{username}</span>
                                <span>{process.env.NEXT_PUBLIC_LOCAL_STUDIO ? "Local demo" : "Beta"}</span>
                            </span>
                            {user ? (
                                <Avatar src={user.avatar_url} name={username} alt={username} className="size-9 object-cover" />
                            ) : (
                                <span className="block size-9 bg-foreground/10" />
                            )}
                        </Link>
                        <button
                            type="button"
                            onClick={onOpenMenu}
                            aria-haspopup="dialog"
                            aria-label="Open menu"
                            className="account-key"
                        >
                            <Menu size={19} className="lg:hidden" />
                            <ChevronDown size={16} className="hidden lg:block" />
                        </button>
                    </div>
                </div>
            </header>
            <Suspense fallback={null}>
                <ProjectBreadcrumb className="studio-trail" />
            </Suspense>
        </>
    );
}
