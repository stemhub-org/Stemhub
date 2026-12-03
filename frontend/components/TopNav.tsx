"use client";

import { Suspense } from "react";
import Link from "next/link";
import { Menu, Search } from "lucide-react";
import { BrandFigure } from "@/app/components/BrandMark";
import { ProjectBreadcrumb } from "@/components/ProjectBreadcrumb";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { Avatar } from "@/components/ui/Avatar";
import { useCurrentUser } from "@/lib/queries";

type TopNavProps = {
    onOpenMenu?: () => void;
    onOpenFinder?: () => void;
};

export default function TopNav({ onOpenMenu, onOpenFinder }: TopNavProps) {
    const { data: user } = useCurrentUser();
    const username = user?.username || "Producer";

    return (
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-background px-4 lg:px-8">
            {onOpenMenu && (
                <button
                    type="button"
                    onClick={onOpenMenu}
                    aria-label="Open menu"
                    className="flex size-10 items-center justify-center text-foreground hover:bg-background-secondary focus-visible:outline-2 focus-visible:outline-foreground lg:hidden"
                >
                    <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
                </button>
            )}
            <Link href="/dashboard" aria-label="StemHub home" className="text-foreground lg:hidden">
                <BrandFigure className="h-7 w-auto" />
            </Link>
            {/* useSearchParams needs a Suspense boundary in a layout */}
            <Suspense fallback={null}>
                <ProjectBreadcrumb className="mr-3 hidden shrink md:block" />
            </Suspense>

            <button
                type="button"
                onClick={onOpenFinder}
                className="flex h-10 min-w-0 flex-1 items-center gap-3 border-[1.5px] border-foreground/30 px-3 text-left text-sm text-foreground-muted transition-colors duration-150 hover:border-foreground/60 focus-visible:outline-2 focus-visible:outline-foreground md:max-w-md"
            >
                <Search size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
                <span className="flex-1 truncate">Find a project or a page</span>
                <kbd className="hidden border border-line px-1.5 font-sans text-xs sm:inline">/</kbd>
            </button>

            <div className="ml-auto flex shrink-0 items-center gap-4">
                <ThemeSwitch className="hidden sm:flex" />
                <Link
                    href="/dashboard/profile"
                    aria-label="Open profile"
                    className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                >
                    <span className="hidden flex-col items-end leading-tight md:flex">
                        <span className="max-w-40 truncate text-sm font-semibold text-foreground">{username}</span>
                        <span className="caps-label text-foreground-muted">Beta</span>
                    </span>
                    {user ? (
                        <Avatar src={user.avatar_url} alt={username} name={username} className="size-10 object-cover" />
                    ) : (
                        <span aria-hidden="true" className="size-10 bg-foreground/10" />
                    )}
                </Link>
            </div>
        </header>
    );
}
