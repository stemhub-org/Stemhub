"use client";
import Link from "next/link";
import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, GitBranch, Globe2, LockKeyhole, History } from "lucide-react";
import { useCurrentUser, useProjects } from "@/lib/queries";
import { apiFetch } from "@/lib/api";
import { recentProjectIds } from "@/lib/recentProjects";
import { branchDisplayName } from "@/lib/branchName";
import { categoryLabel } from "@/lib/categories";
import { plural } from "@/lib/format";
import { formatTimeAgo } from "@/lib/time";
import { useHydrated } from "@/lib/useHydrated";
import { ProjectPrint } from "@/components/ProjectPrint";
import { StudioStage } from "./components/StudioStage";
import { ErrorState } from "@/components/ui/ErrorState";
import NewProjectModal from "@/components/NewProjectModal";
import type { Project, ProjectSummaryResponse } from "@/types/project";
import { DesktopAppCard } from "./components/DesktopAppCard";
import { StudioActivity } from "./components/StudioActivity";

export default function DashboardPage() {
    const { data: user } = useCurrentUser();
    const { data, error, refetch } = useProjects();
    const [creating, setCreating] = useState(false);
    const hydrated = useHydrated();
    const ids = hydrated ? recentProjectIds() : [];
    const projects = [...(data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const recent = [...new Set([...ids.map((id) => projects.find((p) => p.id === id)).filter((p): p is Project => !!p), ...projects])].slice(
        0,
        4,
    );
    const summaries = useQueries({
        queries: recent.map((p) => ({
            queryKey: ["projects", p.id, "summary", "all-branches"],
            queryFn: () => apiFetch<ProjectSummaryResponse>("/projects/" + p.id + "/summary"),
            staleTime: 30000,
        })),
    });
    const owned = projects.filter((p) => p.owner_id === user?.id);
    const visible = owned.filter((p) => p.is_public).length;
    if (error) return <ErrorState title="Impossible de charger ton accueil" error={error} onRetry={() => refetch()} />;
    return (
        <div className="mx-auto max-w-7xl desk">
            <StudioStage preview={recent.find((_, i) => summaries[i]?.data?.has_preview)} onCreate={() => setCreating(true)}>
                {data && user && (
                    <dl>
                        <dt className="sr-only">
                            Projets de <span>{user.username}</span>
                        </dt>
                        <dd>{owned.length}</dd>
                        <dt className="sr-only">Visibilité</dt>
                        <dd className="breakdown">
                            {plural(visible, "public")} · {plural(owned.length - visible, "privé")}
                        </dd>
                        <dt>Partagés avec toi</dt>
                        <dd>{projects.length - owned.length}</dd>
                    </dl>
                )}
            </StudioStage>
            {!data ? (
                <div className="h-96 bg-foreground/[0.04]" aria-label="Chargement" />
            ) : !data.length ? (
                <div className="blank">
                    <h2>Pas encore de projet.</h2>
                    <p>Enregistre dans FL Studio, ou crée ton premier projet ici.</p>
                    <DesktopAppCard />
                </div>
            ) : (
                <>
                    <section>
                        <div className="section-title">
                            <h2>{ids.includes(recent[0]?.id) ? "Reprendre" : "Projets récents"}</h2>
                            <Link href="/dashboard/projects">
                                Tout voir <ArrowRight size={15} />
                            </Link>
                        </div>
                        <div
                            className="sleeves"
                            role="group"
                            aria-label={ids.includes(recent[0]?.id) ? "Reprendre là où tu t’es arrêté" : "Projets récents"}
                        >
                            {recent.map((p) => (
                                <Link key={p.id} href={"/projects?id=" + p.id}>
                                    <div
                                        className="jacket"
                                        onPointerMove={(e) => {
                                            const el = e.currentTarget;
                                            if (e.pointerType !== "mouse") return;
                                            const rect = el.getBoundingClientRect();
                                            el.style.setProperty("--rx", 4 - (8 * (e.clientY - rect.top)) / rect.height + "deg");
                                            el.style.setProperty("--ry", (8 * (e.clientX - rect.left)) / rect.width - 4 + "deg");
                                            el.style.setProperty("--light-x", (100 * (e.clientX - rect.left)) / rect.width + "%");
                                            el.style.setProperty("--light-y", (100 * (e.clientY - rect.top)) / rect.height + "%");
                                        }}
                                    >
                                        <ProjectPrint id={p.id} />
                                        <span className="open-arrow">
                                            <ArrowUpRight size={17} />
                                        </span>
                                    </div>
                                    <strong>{p.name}</strong>
                                    <small>
                                        {p.is_public ? <Globe2 aria-label="Public" size={13} /> : <LockKeyhole aria-label="Privé" size={13} />}
                                        {categoryLabel(p.category)}
                                        {" · "}
                                        <span>{p.owner_id === user?.id ? "À toi" : "Partagé"}</span>
                                    </small>
                                </Link>
                            ))}
                        </div>
                    </section>
                    <div className="desk-bottom">
                        <Latest summaries={summaries} />
                        <aside>
                            <StudioActivity projects={projects} />
                            <DesktopAppCard />
                        </aside>
                    </div>
                </>
            )}
            <NewProjectModal open={creating} onClose={() => setCreating(false)} />
        </div>
    );
}

// All-branch summaries, restricted to the projects shown above.
function Latest({
    summaries,
}: {
    summaries: { data?: ProjectSummaryResponse; isError: boolean; isPending: boolean; refetch: () => unknown }[];
}) {
    const rows = summaries
        .flatMap(({ data }) =>
            data?.recent_versions
                ? data.recent_versions.map((v) => ({ v, p: data.project, branch: data.branches.find((b) => b.name === v.branch_name) }))
                : [],
        )
        .sort((a, b) => b.v.created_at.localeCompare(a.v.created_at))
        .slice(0, 6);
    return (
        <section className="latest">
            <div className="section-title">
                <h2>Dernières versions</h2>
                <History aria-hidden="true" size={17} />
            </div>
            {summaries.some((q) => q.isError) && (
                <p role="status">
                    Certaines versions n’ont pas pu charger.{" "}
                    <button onClick={() => summaries.filter((q) => q.isError).forEach((q) => void q.refetch())}>Réessayer</button>
                </p>
            )}
            {!rows.length && <p>{summaries.some((q) => q.isPending) ? "Chargement des versions…" : "Pas encore de version."}</p>}
            {rows.map(({ v, p, branch }) => (
                <Link key={v.id} href={"/projects/history?id=" + p.id + (branch ? "&branch_id=" + branch.id : "") + "&version_id=" + v.id}>
                    <ProjectPrint id={p.id} />
                    <span className="min-w-0 flex-1">
                        <strong>{v.message || "Sans message"}</strong>
                        <small>
                            {p.name}
                            {v.author && " · " + v.author.username}
                        </small>
                    </span>
                    <span className="branch">
                        <GitBranch size={13} />
                        {branchDisplayName(v.branch_name)}
                    </span>
                    <time dateTime={v.created_at}>{formatTimeAgo(v.created_at)}</time>
                </Link>
            ))}
        </section>
    );
}
