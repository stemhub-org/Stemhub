"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useProjectSummary } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Crumb = { label: ReactNode; href?: string };

/** What comes after the project's name: its tab, or its tab then the page opened from it. */
function subCrumbsOf(pathname: string, tab: string | null, projectId: string): Crumb[] {
    const proposals = { label: "Propositions", href: `/projects?id=${projectId}&tab=pull-requests` };
    if (pathname === "/projects/history") return [{ label: "Versions" }];
    if (pathname === "/projects/pull-requests") return [proposals, { label: "Proposition" }];
    if (tab === "pull-requests") return [{ label: proposals.label }];
    if (tab === "sounds") return [{ label: "Sons" }];
    if (tab === "settings") return [{ label: "Réglages" }];
    return [];
}

/** Overview / Admin / <page> on the admin pages. */
function adminCrumbsOf(pathname: string): Crumb[] {
    return [
        { label: "Accueil", href: "/dashboard" },
        { label: "Admin", href: "/admin" },
        { label: pathname.startsWith("/admin/users") ? "Utilisateurs" : "Plateforme" },
    ];
}

/** Projects / <project> / <tab> / <page>, each part a link back up. Only on project and admin pages. */
export function ProjectBreadcrumb({ className }: { className?: string }) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const projectId = searchParams.get("id");
    if (pathname.startsWith("/admin")) return <Crumbs crumbs={adminCrumbsOf(pathname)} className={className} />;
    if (!pathname.startsWith("/projects") || !projectId) return null;
    const subCrumbs = subCrumbsOf(pathname, searchParams.get("tab"), projectId);
    return <Trail projectId={projectId} subCrumbs={subCrumbs} className={className} />;
}

function Trail({ projectId, subCrumbs, className }: { projectId: string; subCrumbs: Crumb[]; className?: string }) {
    const { data } = useProjectSummary(projectId, null);
    // a neutral bar while loading, never a made-up name
    const name: ReactNode = data?.summary.project.name ?? (
        <span role="status" aria-label="Chargement du projet" className="block h-2.5 w-20 bg-foreground/10" />
    );

    const crumbs: Crumb[] = [
        { label: "Projets", href: "/dashboard/projects" },
        { label: name, href: subCrumbs.length ? `/projects?id=${projectId}` : undefined },
        ...subCrumbs,
    ];

    return <Crumbs crumbs={crumbs} className={className} />;
}

function Crumbs({ crumbs, className }: { crumbs: Crumb[]; className?: string }) {
    return (
        <nav aria-label="Fil d’Ariane" className={cn("min-w-0", className)}>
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
