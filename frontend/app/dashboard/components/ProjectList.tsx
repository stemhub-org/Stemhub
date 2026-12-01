import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { initialsOf } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { formatTimeAgo } from "@/lib/time";
import type { Project } from "@/types/project";

const SHOWN = 6;

type ProjectListProps = {
    projects: Project[];
    currentUserId: string | undefined;
};

export function ProjectList({ projects, currentUserId }: ProjectListProps) {
    const newestFirst = [...projects].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, SHOWN);

    return (
        <section aria-labelledby="your-projects" className="border border-line">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 id="your-projects" className="text-lg font-bold">
                    Your projects
                </h2>
                <Link
                    href="/dashboard/projects"
                    className="flex items-center gap-1.5 caps-label text-foreground-muted transition-colors duration-150 hover:text-foreground dark:hover:text-accent"
                >
                    View all
                    <ArrowRight size={12} aria-hidden="true" />
                </Link>
            </div>
            <ul>
                {newestFirst.map((project) => (
                    <li key={project.id} className="border-b border-line last:border-b-0">
                        <Link
                            href={`/projects?id=${project.id}`}
                            className="group flex items-center gap-4 px-5 py-3.5 transition-colors duration-150 hover:bg-background-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                        >
                            <span
                                aria-hidden="true"
                                className="flex size-10 shrink-0 items-center justify-center bg-foreground text-xs font-extrabold text-background transition-colors duration-150 dark:group-hover:bg-primary dark:group-hover:text-ink"
                            >
                                {initialsOf(project.name)}
                            </span>
                            <span className="min-w-0 flex-1">
                                {/* Lime under the pointer at night only, like the initials: by day nothing changes */}
                                <span className="block truncate font-semibold transition-colors duration-150 dark:group-hover:text-accent">{project.name}</span>
                                <span className="block truncate text-sm text-foreground-muted">
                                    {formatTimeAgo(project.created_at)}
                                    {project.description && ` · ${project.description}`}
                                </span>
                            </span>
                            <span className="hidden shrink-0 items-center gap-2 sm:flex">
                                {project.owner_id !== currentUserId && <Badge tone="inverse">Shared</Badge>}
                                {project.category && <Badge>{project.category}</Badge>}
                                <Badge>{project.is_public ? "Public" : "Private"}</Badge>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
