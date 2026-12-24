"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Selection } from "@/components/StudioMotion";
import { SectionHeading } from "@/components/SectionHeading";
import { useState } from "react";
import { Plus, Search, LayoutGrid, List } from "lucide-react";
import NewProjectModal from "@/components/NewProjectModal";
import { Button } from "@/components/ui/Button";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { categoryLabel } from "@/lib/categories";
import { useCurrentUser, useProjects, useProjectsActivity } from "@/lib/queries";
import type { Project } from "@/types/project";
import { METER_DAYS, ProjectRow } from "./components/ProjectRow";

type Filter = "all" | "mine" | "shared" | "public" | "private";
type Sort = "newest" | "name" | "versions";

const FILTERS = [
    { value: "all", label: "Tous" },
    { value: "mine", label: "À moi" },
    { value: "shared", label: "Partagés avec toi" },
    { value: "public", label: "Publics" },
    { value: "private", label: "Privés" },
] as const;

const SORTS = [
    { value: "newest", label: "Récents" },
    { value: "name", label: "Nom" },
    { value: "versions", label: "Versions" },
] as const;

export default function DashboardProjectsPage() {
    const { data: user } = useCurrentUser();
    const projectsQuery = useProjects();
    const reduced = useReducedMotion();
    const [grid, setGrid] = useState(false);
    const [showNewProject, setShowNewProject] = useState(false);
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [sort, setSort] = useState<Sort>("newest");

    const projects = projectsQuery.data ?? [];
    const activity = useProjectsActivity(projects.map((project) => project.id));
    const activityOf = (id: string) => activity[projects.findIndex((project) => project.id === id)]?.data;

    const isShared = (project: Project) => project.owner_id !== user?.id;
    const filters: Record<Filter, (project: Project) => boolean> = {
        all: () => true,
        mine: (project) => !isShared(project),
        shared: isShared,
        public: (project) => project.is_public,
        private: (project) => !project.is_public,
    };
    const filterOptions = FILTERS.map(({ value, label }) => ({
        value,
        label: `${label} ${projects.filter(filters[value]).length}`,
    }));

    const needle = query.trim().toLowerCase();
    const shown = projects
        .filter(filters[filter])
        .filter(
            (project) => !needle || [project.name, project.description, categoryLabel(project.category)].some((field) => field?.toLowerCase().includes(needle)),
        )
        .sort((a, b) => {
            if (sort === "name") return a.name.localeCompare(b.name, "fr");
            if (sort === "versions") return (activityOf(b.id)?.total_versions ?? 0) - (activityOf(a.id)?.total_versions ?? 0);
            return b.created_at.localeCompare(a.created_at);
        });

    if (projectsQuery.isError) {
        return (
            <ErrorState
                title="Impossible de charger tes projets"
                error={projectsQuery.error}
                onRetry={() => projectsQuery.refetch()}
                className="mx-auto max-w-xl"
            />
        );
    }

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <SectionHeading lead="Tes" accent="projets" count={projectsQuery.data?.length} />
                <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => setShowNewProject(true)}>
                    Nouveau projet
                </Button>
            </header>

            <div className="flex flex-col gap-4">
                <div className="flex gap-2">
                    <label className="relative block flex-1">
                        <span className="sr-only">Trouver un projet</span>
                        <Search
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted"
                        />
                        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Trouver un projet" className="pl-9" />
                    </label>
                    <div className="mode-pair">
                        {[List, LayoutGrid].map((Icon, index) => (
                            <button
                                key={index}
                                aria-label={index ? "Vue en grille" : "Vue en liste"}
                                aria-pressed={grid === !!index}
                                className="view-mode"
                                onClick={() => setGrid(!!index)}
                            >
                                {grid === !!index && <Selection group="library-mode" />}
                                <Icon size={17} />
                            </button>
                        ))}
                    </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <ChoiceChips legend="Afficher" hideLegend options={filterOptions} value={filter} onChange={setFilter} />
                    <ChoiceChips legend="Trier par" hideLegend variant="joined" options={SORTS} value={sort} onChange={setSort} />
                </div>
            </div>

            {!projectsQuery.data && <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />}

            {projectsQuery.data && projects.length === 0 && (
                <section className="flex flex-col items-start gap-3 border border-line p-8">
                    <p className="text-lg font-bold">Pas encore de projet.</p>
                    <p className="max-w-md text-foreground-muted">
                        Enregistre dans FL Studio et ton projet apparaît ici, ou crées-en un vide avec Nouveau projet.
                    </p>
                </section>
            )}

            {projects.length > 0 && shown.length === 0 && (
                <p role="status" className="border border-line p-8 text-foreground-muted">
                    {needle ? `Aucun résultat pour «\u00a0${query.trim()}\u00a0».` : "Aucun projet dans cette liste."}
                </p>
            )}

            {shown.length > 0 && (
                <ul className={grid ? "collection tiled" : "collection"}>
                    {shown.map((project, index) => {
                        const stats = activityOf(project.id);
                        return (
                            <motion.li
                                layout={reduced || shown.length > 100 ? false : "position"}
                                initial={reduced ? false : { opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                    duration: 0.2,
                                    delay: Math.min(index, 6) * 0.024,
                                    layout: { type: "spring", stiffness: 400, damping: 38 },
                                }}
                                key={project.id}
                                className="border-b border-line last:border-b-0"
                            >
                                <ProjectRow
                                    project={project}
                                    shared={isShared(project)}
                                    recentSaves={stats?.daily_activity.slice(-METER_DAYS).map((day) => day.count)}
                                    versions={stats?.total_versions}
                                />
                            </motion.li>
                        );
                    })}
                </ul>
            )}
            <NewProjectModal open={showNewProject} onClose={() => setShowNewProject(false)} />
        </div>
    );
}
