import { Selection } from "@/components/StudioMotion";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type ProjectTab = "project" | "history" | "pull-requests" | "settings";

/** Where each tab lives. History is its own page; the others are the project page with ?tab=. */
export function projectTabHref(projectId: string, tab: ProjectTab): string {
    if (tab === "history") return `/projects/history?id=${projectId}`;
    if (tab === "project") return `/projects?id=${projectId}`;
    return `/projects?id=${projectId}&tab=${tab}`;
}

const LABELS: Record<ProjectTab, string> = {
    project: "Project",
    history: "History",
    "pull-requests": "Proposals",
    settings: "Settings",
};

type ProjectTabsProps = {
    projectId: string;
    active: ProjectTab;
    showSettings: boolean;
};

/** The project's tabs. */
export function ProjectTabs({ projectId, active, showSettings }: ProjectTabsProps) {
    const tabs: ProjectTab[] = showSettings ? ["project", "history", "pull-requests", "settings"] : ["project", "history", "pull-requests"];

    return (
        <nav aria-label="Project" className="relative flex overflow-x-auto border-b border-line [scrollbar-width:none]">
            {tabs.map((tab) => (
                <Link
                    key={tab}
                    href={projectTabHref(projectId, tab)}
                    aria-current={tab === active ? "page" : undefined}
                    className={cn(
                        "flex h-11 shrink-0 items-center gap-2 px-4 caps-label transition-colors duration-150",
                        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                        tab === active
                            ? "text-foreground shadow-[inset_0_-2px_0_var(--foreground)]"
                            : "text-foreground-muted hover:text-foreground",
                    )}
                >
                    {tab === active && <Selection group="project-tab" line />}
                    {LABELS[tab]}
                </Link>
            ))}
        </nav>
    );
}
