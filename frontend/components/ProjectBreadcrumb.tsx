"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useProjectSummary } from "@/lib/queries";
import { cn } from "@/lib/utils";

const subPages: Record<string, string> = {
    "/projects/history": "History",
    "/projects/pull-requests": "Pull requests",
};

/** Projects / <project> / <sub-page>, each part a link back up. Only on project pages. */
export function ProjectBreadcrumb({ className }: { className?: string }) {
    const pathname = usePathname();
    const projectId = useSearchParams().get("id");
    if (!pathname.startsWith("/projects") || !projectId) return null;
    return <Trail projectId={projectId} subPage={subPages[pathname]} className={className} />;
}

function Trail({ projectId, subPage, className }: { projectId: string; subPage?: string; className?: string }) {
    const { data } = useProjectSummary(projectId, null);
    // a neutral bar while loading, never a made-up name
    const name: ReactNode = data?.summary.project.name ?? (
        <span role="status" aria-label="Loading project" className="block h-2.5 w-20 bg-foreground/10" />
    );

    const crumbs: { label: ReactNode; href?: string }[] = [
        { label: "Projects", href: "/dashboard/projects" },
        { label: name, href: subPage ? `/projects?id=${projectId}` : undefined },
        ...(subPage ? [{ label: subPage, href: undefined }] : []),
    ];

    return (
        <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
            <ol className="flex min-w-0 items-center gap-2 caps-label">
                {crumbs.map((crumb, index) => (
                    <li key={index} className="flex min-w-0 items-center gap-2">
                        {index > 0 && <span aria-hidden="true" className="text-foreground-muted">/</span>}
                        {crumb.href ? (
                            <Link
                                href={crumb.href}
                                className="truncate text-foreground-muted transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground"
                            >
                                {crumb.label}
                            </Link>
                        ) : (
                            <span aria-current="page" className="max-w-48 truncate text-foreground">
                                {crumb.label}
                            </span>
                        )}
                    </li>
                ))}
            </ol>
        </nav>
    );
}
