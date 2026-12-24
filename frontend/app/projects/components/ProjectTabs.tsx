import Link from "next/link";
import { Selection } from "@/components/StudioMotion";
import { cn } from "@/lib/utils";

export type ProjectTab = "project" | "history" | "pull-requests" | "sounds" | "settings";

/** Where each tab lives. The versions are their own page; the others are the project page with ?tab=. */
export function projectTabHref(projectId: string, tab: ProjectTab): string {
    if (tab === "history") return `/projects/history?id=${projectId}`;
    if (tab === "project") return `/projects?id=${projectId}`;
    return `/projects?id=${projectId}&tab=${tab}`;
}

export const PROJECT_TAB_LABELS: Record<ProjectTab, string> = {
    project: "Morceau",
    history: "Versions",
    "pull-requests": "Propositions",
    sounds: "Sons",
    settings: "Réglages",
};

type ProjectTabsProps = {
    projectId: string;
    active: ProjectTab;
    showSettings: boolean;
    /** proposals waiting for a decision, shown on their tab */
    waiting?: number;
};

/** The project's tabs. */
export function ProjectTabs({ projectId, active, showSettings, waiting = 0 }: ProjectTabsProps) {
    const tabs: ProjectTab[] = ["project", "history", "pull-requests", "sounds", ...(showSettings ? (["settings"] as const) : [])];

    return (
        <nav aria-label="Projet" className="project-tabs">
            {tabs.map((tab) => (
                <Link
                    key={tab}
                    href={projectTabHref(projectId, tab)}
                    aria-current={tab === active ? "page" : undefined}
                    className={cn(tab === active ? "text-foreground" : "text-foreground-muted hover:text-foreground")}
                >
                    {tab === active && <Selection group="project-tab" line />}
                    {PROJECT_TAB_LABELS[tab]}
                    {tab === "pull-requests" && waiting > 0 && ` · ${waiting}`}
                </Link>
            ))}
        </nav>
    );
}
