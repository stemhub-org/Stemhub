"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { ClipsIcon, FadersIcon, PadsIcon, ProfileIcon, SignalIcon } from "@/components/StudioIcons";
import { initialsOf } from "@/components/ui/Avatar";
import { useProjects } from "@/lib/queries";
import { recentProjectIds } from "@/lib/recentProjects";
import { cn } from "@/lib/utils";

const pages = [
    { name: "Overview", href: "/dashboard", icon: PadsIcon },
    { name: "Projects", href: "/dashboard/projects", icon: ClipsIcon },
    { name: "Explore", href: "/dashboard/explore", icon: SignalIcon },
    { name: "Profile", href: "/dashboard/profile", icon: ProfileIcon },
    { name: "Settings", href: "/dashboard/settings", icon: FadersIcon },
];

const RECENT_PROJECTS = 6;

type Result = { key: string; href: string; label: string; meta: string; kind: "project" | "page" };

function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
    return fields.some((field) => field?.toLowerCase().includes(query));
}

type FinderProps = {
    open: boolean;
    onClose: () => void;
};

// jumps to one of your projects or a page; there is no search API yet, so it only looks through what's loaded
export function Finder({ open, onClose }: FinderProps) {
    if (!open) return null;
    return <FinderDialog onClose={onClose} />;
}

function FinderDialog({ onClose }: { onClose: () => void }) {
    const router = useRouter();
    const listId = useId();
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);
    const { data: projects, isPending, isError } = useProjects();
    const returnFocus = useRef<Element | null>(null);

    useEffect(() => {
        returnFocus.current = document.activeElement;
        return () => (returnFocus.current as HTMLElement | null)?.focus?.();
    }, []);

    const [recent] = useState(recentProjectIds);
    const needle = query.trim().toLowerCase();
    const results = useMemo<Result[]>(() => {
        // opened recently first, then the newest
        const rank = (id: string) => (recent.includes(id) ? recent.indexOf(id) : recent.length);
        const projectResults = (projects ?? [])
            .filter((project) => !needle || matches(needle, project.name, project.category, project.description))
            .sort((a, b) => rank(a.id) - rank(b.id) || b.created_at.localeCompare(a.created_at))
            .slice(0, needle ? undefined : RECENT_PROJECTS)
            .map((project) => ({
                key: `project-${project.id}`,
                href: `/projects?id=${project.id}`,
                label: project.name,
                meta: project.category || "Project",
                kind: "project" as const,
            }));
        const pageResults = pages
            .filter((page) => !needle || matches(needle, page.name))
            .map((page) => ({
                key: `page-${page.href}`,
                href: page.href,
                label: page.name,
                meta: "Page",
                kind: "page" as const,
            }));
        return [...projectResults, ...pageResults];
    }, [projects, needle, recent]);

    const current = Math.min(activeIndex, Math.max(results.length - 1, 0));

    const go = (result: Result | undefined) => {
        if (!result) return;
        onClose();
        router.push(result.href);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((current + 1) % Math.max(results.length, 1));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((current - 1 + results.length) % Math.max(results.length, 1));
        } else if (event.key === "Enter") {
            event.preventDefault();
            go(results[current]);
        } else if (event.key === "Escape") {
            event.preventDefault();
            onClose();
        }
    };

    const optionId = (index: number) => `${listId}-${index}`;

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/50 px-4 pt-[14vh]" onMouseDown={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Find a project or a page"
                onMouseDown={(event) => event.stopPropagation()}
                className="flex max-h-[70vh] w-full max-w-xl flex-col border-[1.5px] border-foreground bg-background text-foreground shadow-[5px_5px_0_var(--panel-shadow)]"
            >
                <div className="flex items-center gap-3 border-b border-line px-4">
                    <Search size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-foreground-muted" />
                    <input
                        autoFocus
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={listId}
                        aria-activedescendant={results.length ? optionId(current) : undefined}
                        aria-label="Find a project or a page"
                        placeholder="Find a project or a page"
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setActiveIndex(0);
                        }}
                        onKeyDown={onKeyDown}
                        className="h-14 min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-foreground-muted focus:outline-none"
                    />
                    <kbd className="border border-line px-1.5 font-sans text-xs text-foreground-muted">Esc</kbd>
                </div>

                <ul id={listId} role="listbox" aria-label="Results" className="overflow-y-auto py-2">
                    {results.map((result, index) => {
                        const selected = index === current;
                        const firstOfKind = index === 0 || results[index - 1].kind !== result.kind;
                        return (
                            <li key={result.key} role="presentation">
                                {firstOfKind && (
                                    <p className="px-4 pb-1.5 pt-3 caps-label text-foreground-muted">
                                        {result.kind === "project" ? (needle ? "Projects" : "Recent projects") : "Pages"}
                                    </p>
                                )}
                                <div
                                    id={optionId(index)}
                                    role="option"
                                    aria-selected={selected}
                                    onMouseMove={() => setActiveIndex(index)}
                                    onClick={() => go(result)}
                                    className={cn(
                                        "mx-2 flex h-11 cursor-pointer items-center gap-3 px-2",
                                        selected && "bg-background-tertiary"
                                    )}
                                >
                                    <ResultIcon result={result} />
                                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{result.label}</span>
                                    <span className="shrink-0 caps-label text-foreground-muted">{result.meta}</span>
                                    {selected && <span aria-hidden="true" className="size-2 shrink-0 lime-marker" />}
                                </div>
                            </li>
                        );
                    })}
                </ul>

                <FinderStatus
                    loading={isPending}
                    failed={isError}
                    empty={results.length === 0}
                    query={query.trim()}
                    noProjects={!needle && projects?.length === 0}
                />
            </div>
        </div>
    );
}

function ResultIcon({ result }: { result: Result }) {
    if (result.kind === "project") {
        return (
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center bg-foreground text-[10px] font-extrabold text-background">
                {initialsOf(result.label)}
            </span>
        );
    }
    const Icon = pages.find((page) => page.href === result.href)?.icon ?? PadsIcon;
    return (
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center border border-line text-foreground-muted">
            <Icon size={14} />
        </span>
    );
}

type FinderStatusProps = { loading: boolean; failed: boolean; empty: boolean; query: string; noProjects: boolean };

function FinderStatus({ loading, failed, empty, query, noProjects }: FinderStatusProps) {
    let message: string | null = null;
    if (empty && query) message = `Nothing matches “${query}”.`;
    else if (loading) message = "Loading your projects…";
    else if (failed) message = "Couldn't load your projects. Pages still work.";
    else if (noProjects) message = "No projects yet. Save in FL Studio and it shows up here.";
    if (!message) return null;
    return (
        <p role="status" className="border-t border-line px-4 py-3 text-sm text-foreground-muted">
            {message}
        </p>
    );
}
