"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AudioUploadButton } from "./components/AudioUploadButton";
import { ProjectPageHeader, ProjectPageHeaderSkeleton } from "./components/ProjectPageHeader";
import { ProjectTabs, type ProjectTab } from "./components/ProjectTabs";
import { BranchPicker } from "./components/BranchPicker";
import { ProjectAudioPlayer } from "./components/ProjectAudioPlayer";
import { RecentVersions } from "./components/RecentVersions";
import { ActivityFeed } from "./components/ActivityFeed";
import { ContributionActivity } from "./components/ContributionActivity";
import { TopContributors } from "./components/TopContributors";
import { ProjectFileList } from "./components/ProjectFileList";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, errorMessage } from "@/lib/api";
import {
    queryKeys,
    useCurrentUser,
    useProjectActivity,
    useProjectSummary,
    useTopContributors,
    useVersionAssets,
} from "@/lib/queries";
import { ProjectSettings } from "./components/ProjectSettings";
import { PullRequestsTab } from "./components/PullRequestsTab";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ToastProvider";
import { rememberProject } from "@/lib/recentProjects";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingSteps } from "@/components/ui/LoadingSteps";
import { branchDisplayName, MAIN_BRANCH } from "@/lib/branchName";

function formatFileCount(hasVersion: boolean, count: number, isLoading: boolean, loadError: string | null): string {
    if (!hasVersion) return "No versions yet";
    if (isLoading) return "Loading files…";
    if (loadError) return "File list unavailable";
    return `${count} audio & MIDI ${count === 1 ? "file" : "files"}`;
}

function FullPageError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
    return (
        <div className="flex min-h-[60vh] items-center justify-center">
            <ErrorState title="Couldn't load this project" error={error} onRetry={onRetry} className="max-w-md" />
        </div>
    );
}

function tabOf(value: string | null): ProjectTab {
    return value === "pull-requests" || value === "settings" ? value : "project";
}

function ProjectPageContent() {
    const params = useSearchParams();
    const projectId = params.get("id");
    if (!projectId) {
        return <FullPageError error={new Error("This project link doesn't work. Go back to your projects.")} />;
    }
    // Keyed so that opening another project starts from a clean state (branch, player).
    return <ProjectOverview key={projectId} projectId={projectId} tab={tabOf(params.get("tab"))} />;
}

function ProjectOverview({ projectId, tab }: { projectId: string; tab: ProjectTab }) {
    // null until the user picks a branch: the summary then shows the first branch.
    const [requestedBranchId, setRequestedBranchId] = useState<string | null>(null);
    const toast = useToast();
    const queryClient = useQueryClient();

    useEffect(() => rememberProject(projectId), [projectId]);

    const summaryQuery = useProjectSummary(projectId, requestedBranchId);
    const { data: activity } = useProjectActivity(projectId);
    const { data: contributors } = useTopContributors(projectId);
    const { data: currentUser } = useCurrentUser();
    // The latest version's audio & MIDI files, read from its manifest. Loaded
    // separately so a failure here never blocks the rest of the project overview.
    const assetsQuery = useVersionAssets(summaryQuery.data?.summary.latest_version_id ?? null);

    const refreshProject = () => queryClient.invalidateQueries({ queryKey: queryKeys.project(projectId) });

    const handleDeleteBranch = async (branchId: string) => {
        try {
            await apiFetch(`/branches/${branchId}`, { method: "DELETE" });
            if (branchId === summaryQuery.data?.branchId) setRequestedBranchId(null);
            await refreshProject();
        } catch (err) {
            toast.error(errorMessage(err, "Couldn't delete the variation"));
        }
    };

    const handleCreateBranch = async (branchName: string) => {
        try {
            const createdBranch = await apiFetch<{ id: string }>(`/projects/${projectId}/branches/`, {
                method: "POST",
                body: JSON.stringify({ name: branchName }),
            });
            setRequestedBranchId(createdBranch.id);
            void refreshProject();
        } catch (err) {
            toast.error(errorMessage(err, "Couldn't create the variation"));
            throw err;
        }
    };

    if (summaryQuery.isPending) {
        return (
            <div aria-busy="true" className="mx-auto flex max-w-7xl flex-col gap-12">
                <div className="flex flex-col gap-8">
                    <ProjectPageHeaderSkeleton />
                    <div className="h-11 bg-foreground/[0.04]" />
                </div>
                <div className="flex h-96 items-center justify-center bg-foreground/[0.04]">
                    <LoadingSteps label="Loading project" />
                </div>
            </div>
        );
    }

    if (summaryQuery.isError) {
        return <FullPageError error={summaryQuery.error} onRetry={() => summaryQuery.refetch()} />;
    }

    const { summary, branchId: selectedBranchId } = summaryQuery.data;
    const isRefreshing = summaryQuery.isFetching;
    const currentUserId = currentUser?.id ?? null;
    const selectedBranchName = branchDisplayName(summary.branches.find((branch) => branch.id === selectedBranchId)?.name || MAIN_BRANCH);
    const latestVersion = summary.recent_versions?.[0];
    const hasVersion = Boolean(summary.latest_version_id);
    // While the summary refreshes (e.g. after a branch switch) the latest version
    // may change too, so the file list shows as loading rather than stale.
    const assetsLoading = hasVersion && (isRefreshing || assetsQuery.isPending);
    const assets = assetsLoading ? [] : (assetsQuery.data ?? []);
    const assetsError =
        assetsLoading || !assetsQuery.isError ? null : errorMessage(assetsQuery.error, "Couldn't load the file list");

    const isOwner = currentUserId !== null && summary.project.owner.id === currentUserId;
    // settings are for the owner only; anyone else lands on the overview
    const activeTab = tab === "settings" && !isOwner ? "project" : tab;

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-12">
            {/* the tabs belong to the header, so they sit closer to it than the sections below */}
            <div className="flex flex-col gap-8">
                <ProjectPageHeader
                    ownerUsername={summary.project.owner.username}
                    projectName={summary.project.name}
                    branchName={selectedBranchName}
                    description={summary.project.description || ""}
                    versionCount={activity?.total_versions}
                    // the preview belongs to the player of the Project tab
                    action={activeTab === "project" && <AudioUploadButton projectId={projectId} onSuccess={() => void refreshProject()} />}
                />
                <ProjectTabs projectId={projectId} active={activeTab} showSettings={isOwner} />
            </div>

            {activeTab === "pull-requests" && (
                <PullRequestsTab
                    projectId={projectId}
                    ownerId={summary.project.owner.id}
                    currentUserId={currentUserId}
                    branches={summary.branches.filter((branch) => !branch.is_deleted)}
                />
            )}

            {activeTab === "settings" && currentUserId && (
                <ProjectSettings project={summary.project} currentUserId={currentUserId} />
            )}

            {activeTab === "project" && (
                <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <div className="flex min-w-0 flex-col gap-8">
                        <div className="flex flex-wrap items-center gap-3">
                            <BranchPicker
                                branches={summary.branches}
                                selectedBranchId={selectedBranchId}
                                onBranchChange={setRequestedBranchId}
                                isOwner={isOwner}
                                onDelete={handleDeleteBranch}
                                onCreate={isOwner ? handleCreateBranch : undefined}
                            />
                            {isRefreshing && <span className="caps-label text-foreground-muted">Updating…</span>}
                        </div>

                        <ProjectAudioPlayer projectId={projectId} projectName={summary.project.name} hasPreview={summary.has_preview} />

                        <section aria-label="Latest version" className="flex flex-wrap items-center gap-3 border border-line px-5 py-4">
                            <span className="caps-label text-foreground-muted">Latest version</span>
                            {latestVersion?.message && <span className="font-semibold">“{latestVersion.message}”</span>}
                            {latestVersion?.source_daw && <Badge tone="inverse">{latestVersion.source_daw}</Badge>}
                            <Badge tone={assets.length > 0 ? "accent" : "neutral"}>
                                {formatFileCount(hasVersion, assets.length, assetsLoading, assetsError)}
                            </Badge>
                            {latestVersion?.source_project_filename && (
                                <span className="ml-auto truncate text-sm text-foreground-muted">{latestVersion.source_project_filename}</span>
                            )}
                        </section>

                        <ProjectFileList assets={assets} hasVersion={hasVersion} isLoading={assetsLoading} loadError={assetsError} />

                        <RecentVersions versions={summary.recent_versions} projectId={projectId} branchId={selectedBranchId || undefined} />
                    </div>

                    <aside className="flex min-w-0 flex-col gap-8">
                        <ContributionActivity
                            dailyActivity={activity?.daily_activity || []}
                            totalVersions={activity?.total_versions || 0}
                            totalContributors={activity?.total_contributors || 0}
                            since={summary.project.created_at}
                        />
                        <TopContributors contributors={contributors?.contributors || []} />
                        <ActivityFeed projectId={projectId} />
                    </aside>
                </div>
            )}
        </div>
    );
}

export default function ProjectPage() {
    return (
        <Suspense
            fallback={
                <div aria-busy="true" className="m-6 flex h-96 items-center justify-center bg-foreground/[0.04] lg:m-8">
                    <LoadingSteps label="Loading project" />
                </div>
            }
        >
            <ProjectPageContent />
        </Suspense>
    );
}
