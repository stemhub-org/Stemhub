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
import { useCurrentUser, useProjects, useProjectsActivity } from "@/lib/queries";
import type { Project } from "@/types/project";
import { METER_DAYS, ProjectRow } from "./components/ProjectRow";

type Filter = "all" | "mine" | "shared" | "public" | "private";
type Sort = "newest" | "name" | "versions";

const SORTS = [
    { value: "newest", label: "Newest" },
    { value: "name", label: "Name" },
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
    const filterOptions = (["all", "mine", "shared", "public", "private"] as const).map((value) => ({
        value,
        label: `${value === "shared" ? "Shared with you" : value[0].toUpperCase() + value.slice(1)} ${projects.filter(filters[value]).length}`,
    }));

    const needle = query.trim().toLowerCase();
    const shown = projects
        .filter(filters[filter])
        .filter(
            (project) => !needle || [project.name, project.description, project.category].some((field) => field?.toLowerCase().includes(needle)),
        )
        .sort((a, b) => {
            if (sort === "name") return a.name.localeCompare(b.name);
            if (sort === "versions") return (activityOf(b.id)?.total_versions ?? 0) - (activityOf(a.id)?.total_versions ?? 0);
            return b.created_at.localeCompare(a.created_at);
        });

    if (projectsQuery.isError) {
        return (
            <ErrorState
                title="Couldn't load your projects"
                error={projectsQuery.error}
                onRetry={() => projectsQuery.refetch()}
                className="mx-auto max-w-xl"
            />
        );
    }

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <SectionHeading lead="Project" accent="library" count={projectsQuery.data?.length} />
                <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => setShowNewProject(true)}>
                    New project
                </Button>
            </header>

            <div className="flex flex-col gap-4">
                <div className="flex gap-2">
                    <label className="relative block flex-1">
                        <span className="sr-only">Find a project</span>
                        <Search
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted"
                        />
                        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a project" className="pl-9" />
                    </label>
                    <div className="mode-pair">
                        {[List, LayoutGrid].map((Icon, index) => (
                            <button
                                key={index}
                                aria-label={index ? "Grid view" : "List view"}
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
                    <ChoiceChips legend="Show" hideLegend variant="joined" options={filterOptions} value={filter} onChange={setFilter} />
                    <ChoiceChips legend="Sort by" hideLegend variant="joined" options={SORTS} value={sort} onChange={setSort} />
                </div>
            </div>

            {!projectsQuery.data && <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />}

            {projectsQuery.data && projects.length === 0 && (
                <section className="flex flex-col items-start gap-3 border border-line p-8">
                    <p className="text-lg font-bold">No projects yet.</p>
                    <p className="max-w-md text-foreground-muted">
                        Save in FL Studio and it shows up here, or start an empty one with New project.
                    </p>
                </section>
            )}

            {projects.length > 0 && shown.length === 0 && (
                <p role="status" className="border border-line p-8 text-foreground-muted">
                    {needle ? `Nothing matches “${query.trim()}”.` : "No project in this list."}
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
