"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/ui/ErrorState";
import { useCurrentUser, useProjectSummary } from "@/lib/queries";
import { rememberProject } from "@/lib/recentProjects";
import { ProjectFrame, ProjectFrameSkeleton, useProjectRole } from "./components/ProjectFrame";
import { ProjectSettings } from "./components/ProjectSettings";
import type { ProjectTab } from "./components/ProjectTabs";
import { PublicProject } from "./components/PublicProject";
import { PullRequestsTab } from "./components/PullRequestsTab";
import { SongTab } from "./components/SongTab";
import { SoundsTab } from "./components/SoundsTab";

function FullPageError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
    return (
        <div className="flex min-h-[60vh] items-center justify-center">
            <ErrorState title="Impossible de charger ce projet" error={error} onRetry={onRetry} className="max-w-md" />
        </div>
    );
}

function tabOf(value: string | null): ProjectTab {
    return value === "pull-requests" || value === "sounds" || value === "settings" ? value : "project";
}

function ProjectPageContent() {
    const params = useSearchParams();
    const projectId = params.get("id");
    if (!projectId) {
        return <FullPageError error={new Error("Ce lien ne mène à aucun projet. Reviens à tes projets.")} />;
    }
    // Keyed so that opening another project starts from a clean state (branch, player).
    return <ProjectPageBody key={projectId} projectId={projectId} tab={tabOf(params.get("tab"))} />;
}

function ProjectPageBody({ projectId, tab }: { projectId: string; tab: ProjectTab }) {
    // null until the user picks a branch: the summary then shows the first branch.
    const [requestedBranchId, setRequestedBranchId] = useState<string | null>(null);
    useEffect(() => rememberProject(projectId), [projectId]);

    const summaryQuery = useProjectSummary(projectId, requestedBranchId);
    const { data: currentUser } = useCurrentUser();
    const { role, pending, people } = useProjectRole(summaryQuery.data?.summary.project);

    if (summaryQuery.isError) {
        return <FullPageError error={summaryQuery.error} onRetry={() => void summaryQuery.refetch()} />;
    }
    if (summaryQuery.isPending || pending) return <ProjectFrameSkeleton />;

    const { summary, branchId } = summaryQuery.data;
    const { project } = summary;
    if (role === null && project.is_public) return <PublicProject summary={summary} people={people} />;

    // settings are for the owner only; anyone else lands on the song
    const activeTab = tab === "settings" && role !== "owner" ? "project" : tab;

    return (
        <ProjectFrame project={project} active={activeTab}>
            {activeTab === "project" && <SongTab summary={summary} branchId={branchId} role={role} onBranchChange={setRequestedBranchId} />}
            {activeTab === "sounds" && <SoundsTab projectId={projectId} versionId={summary.latest_version_id} />}
            {activeTab === "pull-requests" && (
                <PullRequestsTab
                    projectId={projectId}
                    ownerId={project.owner.id}
                    currentUserId={currentUser?.id ?? null}
                    branches={summary.branches.filter((branch) => !branch.is_deleted)}
                />
            )}
            {activeTab === "settings" && currentUser && <ProjectSettings project={project} currentUserId={currentUser.id} />}
        </ProjectFrame>
    );
}

export default function ProjectPage() {
    return (
        <Suspense fallback={<ProjectFrameSkeleton />}>
            <ProjectPageContent />
        </Suspense>
    );
}
