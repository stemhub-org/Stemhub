"use client";

import type { ReactNode } from "react";
import { ProjectPrint } from "@/components/ProjectPrint";
import { Avatar } from "@/components/ui/Avatar";
import { categoryLabel } from "@/lib/categories";
import type { ProjectDetail } from "@/types/project";

const SHOWN_PEOPLE = 5;

/** The cover, the title, who makes it, and what can be done with it. */
export function ProjectPageHeader({
    project,
    people,
    facts = [],
    actions,
}: {
    project: ProjectDetail;
    /** usernames, the owner first */
    people: string[];
    /** short facts after the category, e.g. "10 versions" */
    facts?: string[];
    actions?: ReactNode;
}) {
    const meta = [categoryLabel(project.category), project.is_public ? "Public" : "Privé", ...facts];
    return (
        <header className="project-head">
            <ProjectPrint className="project-cover" id={project.id} />
            <div className="min-w-0 flex-1">
                <h1 className="project-title">{project.name}</h1>
                <p className="project-meta">{meta.join(" · ")}</p>
                {project.description && <p className="project-about">{project.description}</p>}
                <div className="project-people">
                    <span className="flex">
                        {people.slice(0, SHOWN_PEOPLE).map((name) => (
                            <Avatar key={name} alt="" name={name} className="project-person" />
                        ))}
                    </span>
                    <span className="min-w-0 truncate">{people.join(", ")}</span>
                </div>
            </div>
            {actions && <div className="project-actions">{actions}</div>}
        </header>
    );
}

/** The header's frame while the project loads. */
export function ProjectPageHeaderSkeleton() {
    return (
        <div aria-hidden="true" className="project-head">
            <span className="project-cover bg-foreground/[0.06]" />
            <div className="flex flex-1 flex-col gap-4">
                <span className="h-12 w-2/3 max-w-md bg-foreground/[0.06]" />
                <span className="h-4 w-40 bg-foreground/[0.04]" />
                <span className="h-8 w-56 bg-foreground/[0.04]" />
            </div>
        </div>
    );
}
