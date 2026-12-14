"use client";

import { useRef } from "react";
import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { RollingLabel } from "@/components/ui/RollingLabel";
import { useSlidingMark } from "@/lib/useSlidingMark";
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

/** The project's tabs, spoken like the floating bar: corner marks slide to the open tab, its name rolls in bright. */
export function ProjectTabs({ projectId, active, showSettings }: ProjectTabsProps) {
    const tabs: ProjectTab[] = showSettings ? ["project", "history", "pull-requests", "settings"] : ["project", "history", "pull-requests"];
    const navRef = useRef<HTMLElement>(null);
    const mark = useSlidingMark(navRef, "[aria-current='page']", active);

    return (
        <nav ref={navRef} aria-label="Project" className="relative flex overflow-x-auto border-b border-line [scrollbar-width:none]">
            {mark && (
                <span
                    aria-hidden="true"
                    className={cn("absolute inset-y-1.5", mark.animate && "transition-[left,width] duration-500 ease-snap motion-reduce:transition-none")}
                    style={{ left: mark.left, width: mark.width }}
                >
                    <Corners className="border-foreground dark:border-primary" />
                </span>
            )}
            {tabs.map((tab) => (
                <Link
                    key={tab}
                    href={projectTabHref(projectId, tab)}
                    aria-current={tab === active ? "page" : undefined}
                    className="group relative flex h-11 shrink-0 items-center px-4 caps-label text-foreground-muted focus-corners [--focus-inset:2px]"
                >
                    <RollingLabel text={LABELS[tab]} rolled={tab === active} />
                </Link>
            ))}
        </nav>
    );
}
