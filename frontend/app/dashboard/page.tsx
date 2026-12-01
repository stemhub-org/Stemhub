"use client";

import { useState } from "react";
import { Download, Plus } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { useCreateProject, useCurrentUser, useProjects, useStorageUsage } from "@/lib/queries";
import { recentProjectIds } from "@/lib/recentProjects";
import { sessionOf } from "@/lib/time";
import { useHydrated } from "@/lib/useHydrated";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatGrid } from "@/components/ui/StatGrid";
import NewProjectModal from "@/components/NewProjectModal";
import { useToast } from "@/components/ToastProvider";
import { ContinueCard } from "./components/ContinueCard";
import { PluginCard } from "./components/PluginCard";
import { ProjectList } from "./components/ProjectList";
import { StudioActivity } from "./components/StudioActivity";

function splitSize(bytes: number | undefined): { value: string; unit?: string } {
    if (bytes === undefined) return { value: "—" };
    const [value, unit] = formatBytes(bytes).split(" ");
    return { value, unit };
}

export default function DashboardPage() {
    const toast = useToast();
    const userQuery = useCurrentUser();
    const projectsQuery = useProjects();
    const { data: storage } = useStorageUsage();
    const createProject = useCreateProject();
    // the last opened project lives in this browser only, so it's read after hydration
    const hydrated = useHydrated();
    const [showNewProject, setShowNewProject] = useState(false);
    const [newProjectName, setNewProjectName] = useState("");
    const [newProjectDesc, setNewProjectDesc] = useState("");
    const [newProjectCategory, setNewProjectCategory] = useState("General");

    const handleCreateProject = async () => {
        if (!newProjectName.trim()) return;
        try {
            await createProject.mutateAsync({
                name: newProjectName.trim(),
                description: newProjectDesc.trim() || null,
                category: newProjectCategory,
            });
            setShowNewProject(false);
            setNewProjectName("");
            setNewProjectDesc("");
            setNewProjectCategory("General");
        } catch (err) {
            toast.error(errorMessage(err, "Failed to create project"));
        }
    };

    if (projectsQuery.isError) {
        return (
            <ErrorState
                title="Couldn't load your dashboard"
                error={projectsQuery.error}
                onRetry={() => projectsQuery.refetch()}
                className="mx-auto max-w-xl"
            />
        );
    }

    const user = userQuery.data;
    const projects = projectsQuery.data;
    const owned = projects?.filter((project) => project.owner_id === user?.id) ?? [];
    const shared = (projects?.length ?? 0) - owned.length;
    const publicCount = owned.filter((project) => project.is_public).length;
    const lastOpenedId = hydrated ? recentProjectIds().find((id) => projects?.some((project) => project.id === id)) : undefined;
    const lastOpened = projects?.find((project) => project.id === lastOpenedId);
    const size = splitSize(storage?.total_bytes);

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <header className="flex flex-col gap-6">
                <div className="min-w-0">
                    <p className="caps-label text-foreground-muted">
                        {user ? user.username : <span aria-label="Loading" className="inline-block h-3 w-24 bg-foreground/10" />}
                    </p>
                    {/* the user's clock, so it's only known after hydration */}
                    <h1 className="mt-3 font-display text-title font-extrabold uppercase">
                        {hydrated ? sessionOf(new Date().getHours()) : <span className="inline-block w-[5em]" />}{" "}
                        <span className="inline-block -rotate-2 bg-primary px-[0.12em] text-primary-foreground">Session</span>
                    </h1>
                    <p className="mt-3 text-foreground-muted">Your projects and the latest saves from your studio.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    {/* wired in its own issue: importing a project from the browser */}
                    <Button variant="secondary" icon={<Download size={16} aria-hidden="true" />} disabled title="Coming soon">
                        Import
                    </Button>
                    <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => setShowNewProject(true)}>
                        New project
                    </Button>
                </div>
            </header>

            {projects ? (
                <StatGrid
                    variant="display"
                    stats={[
                        {
                            label: "Projects",
                            value: owned.length,
                            hint: `${publicCount} public · ${owned.length - publicCount} private`,
                        },
                        { label: "Shared with you", value: shared, hint: "Projects where you collaborate" },
                        { label: "Storage", value: size.value, unit: size.unit, hint: "Free during the beta" },
                    ]}
                />
            ) : (
                <div aria-hidden="true" className="h-36 bg-foreground/[0.04]" />
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="min-w-0">
                    {!projects && <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />}
                    {projects?.length === 0 && (
                        <section className="flex flex-col items-start gap-3 border border-line p-8">
                            <p className="caps-label text-foreground-muted">Your projects</p>
                            <p className="text-lg font-bold">No projects yet.</p>
                            <p className="max-w-md text-foreground-muted">
                                Save in FL Studio and it shows up here, or start an empty one with New project.
                            </p>
                        </section>
                    )}
                    {projects && projects.length > 0 && <ProjectList projects={projects} currentUserId={user?.id} />}
                </div>

                <aside className="flex min-w-0 flex-col gap-6">
                    {lastOpened && <ContinueCard project={lastOpened} />}
                    {projects && projects.length > 0 && <StudioActivity projects={projects} />}
                    <PluginCard />
                </aside>
            </div>

            <NewProjectModal
                open={showNewProject}
                onClose={() => setShowNewProject(false)}
                name={newProjectName}
                onNameChange={setNewProjectName}
                description={newProjectDesc}
                onDescriptionChange={setNewProjectDesc}
                category={newProjectCategory}
                onCategoryChange={setNewProjectCategory}
                creating={createProject.isPending}
                onCreate={handleCreateProject}
            />
        </div>
    );
}
