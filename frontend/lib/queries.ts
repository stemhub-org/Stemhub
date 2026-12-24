"use client";

import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
    ActivityStatsResponse,
    AssetSummary,
    Collaborator,
    Project,
    ProjectSummaryResponse,
    VersionDiffHistoryEntry,
} from "@/types/project";
import type { Challenge, CommunityEvent, CreatorSort, ExploreFeedItem, ExploreProject, PlatformUpdate, Producer } from "@/types/explore";
import type { AcceptPullRequest, NewPullRequest, PullRequest, PullRequestMixerDiff } from "@/types/pullRequest";
import type { PublicProfile, StorageUsage, UserProfile } from "@/types/user";
import { ApiError, apiFetch } from "./api";

/** Cache keys, shared so mutations can invalidate them (e.g. after a profile update). */
export const queryKeys = {
    currentUser: ["auth", "me"] as const,
    storageUsage: ["auth", "me", "storage"] as const,
    projects: ["projects"] as const,
    /** Prefix of everything cached for one project; invalidate it after a branch change. */
    project: (projectId: string) => ["projects", projectId] as const,
    projectSummary: (projectId: string, branchId: string | null) =>
        ["projects", projectId, "summary", branchId] as const,
    projectActivity: (projectId: string) => ["projects", projectId, "activity"] as const,
    /** Everything since a date (ISO), for the Overview. */
    projectActivitySince: (projectId: string, since: string) => ["projects", projectId, "activity-since", since] as const,
    versionAssets: (versionId: string) => ["versions", versionId, "assets"] as const,
    branchDiffHistory: (branchId: string) => ["branches", branchId, "diff-history"] as const,
    pullRequests: (projectId: string) => ["projects", projectId, "pull-requests"] as const,
    pullRequest: (pullRequestId: string) => ["pull-requests", pullRequestId] as const,
    /** Under its pull request's key: invalidating the pull request reloads its diff too. */
    pullRequestDiff: (pullRequestId: string) => ["pull-requests", pullRequestId, "diff"] as const,
    collaborators: (projectId: string) => ["projects", projectId, "collaborators"] as const,
    explore: (part: string) => ["explore", part] as const,
    producer: (username: string) => ["producers", username] as const,
    producerProjects: (username: string) => ["producers", username, "projects"] as const,
};

export function useCurrentUser() {
    return useQuery<UserProfile, ApiError>({
        queryKey: queryKeys.currentUser,
        queryFn: () => apiFetch<UserProfile>("/auth/me"),
    });
}

/** The space each project the user owns takes (Settings, storage tab). */
export function useStorageUsage() {
    return useQuery<StorageUsage, ApiError>({
        queryKey: queryKeys.storageUsage,
        queryFn: () => apiFetch<StorageUsage>("/auth/me/storage"),
    });
}

export function useProjects() {
    return useQuery<Project[], ApiError>({
        queryKey: queryKeys.projects,
        queryFn: () => apiFetch<Project[]>("/projects/"),
        select: (projects) => projects.filter((project) => !project.is_deleted),
    });
}

export interface NewProject {
    name: string;
    description: string | null;
    category: string;
    is_public?: boolean;
}

export function useCreateProject() {
    const queryClient = useQueryClient();
    return useMutation<Project, ApiError, NewProject>({
        mutationFn: (project) =>
            apiFetch<Project>("/projects/", { method: "POST", body: JSON.stringify(project) }),
        onSuccess: (created) => {
            queryClient.setQueryData<Project[]>(queryKeys.projects, (projects) =>
                projects ? [created, ...projects] : projects,
            );
        },
    });
}

export type ProjectChanges = Partial<Pick<Project, "name" | "description" | "category" | "is_public">>;

/** Owner only. Refreshes everything shown about the project, and the project lists. */
export function useUpdateProject(projectId: string) {
    const queryClient = useQueryClient();
    return useMutation<Project, ApiError, ProjectChanges>({
        mutationFn: (changes) => apiFetch<Project>(`/projects/${projectId}`, { method: "PUT", body: JSON.stringify(changes) }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.projects });
        },
    });
}

/** Owner only. The project is hidden at once from the lists; its own pages are left by the caller. */
export function useDeleteProject(projectId: string) {
    const queryClient = useQueryClient();
    return useMutation<void, ApiError, void>({
        mutationFn: () => apiFetch<void>(`/projects/${projectId}`, { method: "DELETE" }),
        onSuccess: () => {
            queryClient.setQueryData<Project[]>(queryKeys.projects, (projects) =>
                projects?.filter((project) => project.id !== projectId),
            );
        },
    });
}

export interface ProjectSummaryResult {
    summary: ProjectSummaryResponse;
    /** The branch the summary is for: the requested one if it exists, else the first one, else "". */
    branchId: string;
}

/**
 * Loads a project summary for one branch. Without a branch, or with one that
 * no longer exists, it falls back to the project's first branch, and to the
 * all-branches summary when the project has none.
 */
export async function fetchProjectSummary(
    projectId: string,
    branchId: string | null,
): Promise<ProjectSummaryResult> {
    const summaryPath = `/projects/${projectId}/summary`;

    if (branchId) {
        try {
            const summary = await apiFetch<ProjectSummaryResponse>(`${summaryPath}?branch_id=${branchId}`);
            return { summary, branchId };
        } catch (error) {
            // 404: the branch was deleted or belongs to another project.
            if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
    }

    const allBranches = await apiFetch<ProjectSummaryResponse>(summaryPath);
    const firstBranchId = allBranches.branches[0]?.id;
    if (!firstBranchId) return { summary: allBranches, branchId: "" };

    const summary = await apiFetch<ProjectSummaryResponse>(`${summaryPath}?branch_id=${firstBranchId}`);
    return { summary, branchId: firstBranchId };
}

export function useProjectSummary(projectId: string, branchId: string | null) {
    return useQuery<ProjectSummaryResult, ApiError>({
        queryKey: queryKeys.projectSummary(projectId, branchId),
        queryFn: () => fetchProjectSummary(projectId, branchId),
        // Keep showing the previous branch while the next one loads.
        placeholderData: keepPreviousData,
    });
}

export function useProjectActivity(projectId: string) {
    return useQuery<ActivityStatsResponse, ApiError>({
        queryKey: queryKeys.projectActivity(projectId),
        queryFn: () => apiFetch<ActivityStatsResponse>(`/projects/${projectId}/stats/activity`),
    });
}

/** The activity of several projects, one request each (there is no route for all of them at once). */
export function useProjectsActivity(projectIds: string[]) {
    return useQueries({
        queries: projectIds.map((projectId) => ({
            queryKey: queryKeys.projectActivity(projectId),
            queryFn: () => apiFetch<ActivityStatsResponse>(`/projects/${projectId}/stats/activity`),
        })),
    });
}

export function useVersionAssets(versionId: string | null) {
    return useQuery<AssetSummary[], ApiError>({
        queryKey: queryKeys.versionAssets(versionId ?? ""),
        queryFn: () => apiFetch<AssetSummary[]>(`/versions/${versionId}/assets`),
        enabled: Boolean(versionId),
    });
}

/** The history of several branches, one request each, so every branch shows up as soon as its own is back. */
export function useBranchesDiffHistory(branchIds: string[]) {
    return useQueries({
        queries: branchIds.map((branchId) => ({
            queryKey: queryKeys.branchDiffHistory(branchId),
            queryFn: () => apiFetch<VersionDiffHistoryEntry[]>(`/branches/${branchId}/versions/diff-history`),
        })),
    });
}

// ── Pull requests ──

export function usePullRequests(projectId: string) {
    return useQuery<PullRequest[], ApiError>({
        queryKey: queryKeys.pullRequests(projectId),
        queryFn: () => apiFetch<PullRequest[]>(`/projects/${projectId}/pull-requests`),
        enabled: Boolean(projectId),
    });
}

/** Several projects' proposals, for the Overview; same cache as each project's tab. */
export function useProjectsPullRequests(projectIds: string[]) {
    return useQueries({
        queries: projectIds.map((projectId) => ({
            queryKey: queryKeys.pullRequests(projectId),
            queryFn: () => apiFetch<PullRequest[]>(`/projects/${projectId}/pull-requests`),
        })),
    });
}

export function usePullRequest(pullRequestId: string) {
    return useQuery<PullRequest, ApiError>({
        queryKey: queryKeys.pullRequest(pullRequestId),
        queryFn: () => apiFetch<PullRequest>(`/pull-requests/${pullRequestId}`),
        enabled: Boolean(pullRequestId),
    });
}

/** Mixer changes accepting would apply. Only an open pull request has a diff (the backend answers 409 otherwise). */
export function usePullRequestDiff(pullRequestId: string, enabled: boolean) {
    return useQuery<PullRequestMixerDiff, ApiError>({
        queryKey: queryKeys.pullRequestDiff(pullRequestId),
        queryFn: () => apiFetch<PullRequestMixerDiff>(`/pull-requests/${pullRequestId}/diff`),
        enabled: enabled && Boolean(pullRequestId),
    });
}

export function useCollaborators(projectId: string) {
    return useQuery<Collaborator[], ApiError>({
        queryKey: queryKeys.collaborators(projectId),
        queryFn: () => apiFetch<Collaborator[]>(`/projects/${projectId}/collaborators/`),
        enabled: Boolean(projectId),
    });
}

export type CollaboratorRole = "Viewer" | "Editor" | "Admin";

export const COLLABORATOR_ROLES = [
    { value: "Viewer", label: "Lecture", hint: "Écoute et télécharge" },
    { value: "Editor", label: "Édition", hint: "Enregistre aussi des versions et propose des variantes" },
    { value: "Admin", label: "Admin", hint: "Accepte aussi les propositions dans le mix original" },
] as const;

export interface CollaboratorInvite {
    username: string;
    role: CollaboratorRole;
}

/** Adds an existing StemHub account to a project; the API refuses unknown names and the owner. */
export function inviteCollaborator(projectId: string, invite: CollaboratorInvite) {
    return apiFetch<Collaborator>(`/projects/${projectId}/collaborators/`, { method: "POST", body: JSON.stringify(invite) });
}

export function useInviteCollaborator(projectId: string) {
    const queryClient = useQueryClient();
    return useMutation<Collaborator, ApiError, CollaboratorInvite>({
        mutationFn: (invite) => inviteCollaborator(projectId, invite),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.collaborators(projectId) }),
    });
}

export function useRemoveCollaborator(projectId: string) {
    const queryClient = useQueryClient();
    return useMutation<void, ApiError, string>({
        mutationFn: (userId) => apiFetch<void>(`/projects/${projectId}/collaborators/${userId}`, { method: "DELETE" }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.collaborators(projectId) }),
    });
}

/**
 * After a change, the pull request's own cache gets the response, and the
 * whole project is refreshed: its PR list, its activity feed, and (on
 * accept, which adds a version to the target branch) its summary.
 */
function usePullRequestMutation<Variables>(
    projectId: string,
    request: (variables: Variables) => Promise<PullRequest>,
    /** For a change to an existing PR: its id, reloaded when the change is refused (it may have been closed meanwhile). */
    pullRequestIdOf?: (variables: Variables) => string,
) {
    const queryClient = useQueryClient();
    return useMutation<PullRequest, ApiError, Variables>({
        mutationFn: request,
        onSuccess: (pullRequest) => {
            queryClient.setQueryData(queryKeys.pullRequest(pullRequest.id), pullRequest);
            void queryClient.invalidateQueries({ queryKey: queryKeys.project(projectId) });
        },
        onError: (_error, variables) => {
            if (pullRequestIdOf) {
                void queryClient.invalidateQueries({ queryKey: queryKeys.pullRequest(pullRequestIdOf(variables)) });
            }
        },
    });
}

export function useCreatePullRequest(projectId: string) {
    return usePullRequestMutation<NewPullRequest>(projectId, (pullRequest) =>
        apiFetch<PullRequest>(`/projects/${projectId}/pull-requests`, {
            method: "POST",
            body: JSON.stringify(pullRequest),
        }),
    );
}

export function useClosePullRequest(projectId: string) {
    return usePullRequestMutation<string>(projectId, (pullRequestId) =>
        apiFetch<PullRequest>(`/pull-requests/${pullRequestId}/close`, { method: "POST" }),
        (pullRequestId) => pullRequestId,
    );
}

export function useAcceptPullRequest(projectId: string) {
    return usePullRequestMutation<AcceptPullRequest>(
        projectId,
        ({ pullRequestId, reviewedSourceHeadId }) =>
            apiFetch<PullRequest>(`/pull-requests/${pullRequestId}/accept`, {
                method: "POST",
                ...(reviewedSourceHeadId
                    ? { body: JSON.stringify({ expected_source_head_version_id: reviewedSourceHeadId }) }
                    : {}),
            }),
        ({ pullRequestId }) => pullRequestId,
    );
}

// ── Explore and community ──

export function useExploreFeed() {
    return useQuery<ExploreFeedItem[], ApiError>({
        queryKey: queryKeys.explore("feed"),
        queryFn: () => apiFetch("/explore/feed"),
    });
}

/** Creators with a public project, ranked as asked: see docs/explore-creator-ranking.md. Each ranking is loaded once. */
export function useExploreProducers(sort: CreatorSort = "trending") {
    return useQuery<Producer[], ApiError>({
        queryKey: queryKeys.explore(`producers:${sort}`),
        queryFn: () => apiFetch(`/explore/producers?sort=${sort}`),
        // rankings cover 7 and 30 days: switching back and forth doesn't need a new request
        staleTime: 5 * 60_000,
    });
}

/** Public projects, the most liked first. */
export function useExploreProjects() {
    return useQuery<ExploreProject[], ApiError>({
        queryKey: queryKeys.explore("projects"),
        queryFn: () => apiFetch("/explore/projects?sort_by=trending"),
    });
}

export function useChangelog() {
    return useQuery<PlatformUpdate[], ApiError>({
        queryKey: queryKeys.explore("changelog"),
        queryFn: () => apiFetch("/explore/changelog"),
    });
}

export function useChallenges() {
    return useQuery<Challenge[], ApiError>({
        queryKey: queryKeys.explore("challenges"),
        queryFn: () => apiFetch("/community/challenges?status=active"),
    });
}

export function useCommunityEvents() {
    return useQuery<CommunityEvent[], ApiError>({
        queryKey: queryKeys.explore("events"),
        queryFn: () => apiFetch("/community/events"),
    });
}

// ── Other producers ──

export function useProducer(username: string) {
    return useQuery<PublicProfile, ApiError>({
        queryKey: queryKeys.producer(username),
        queryFn: () => apiFetch<PublicProfile>(`/users/${encodeURIComponent(username)}`),
    });
}

/** A producer's public projects, newest first. */
export function useProducerProjects(username: string) {
    return useQuery<ExploreProject[], ApiError>({
        queryKey: queryKeys.producerProjects(username),
        queryFn: () => apiFetch<ExploreProject[]>(`/users/${encodeURIComponent(username)}/projects`),
    });
}

/** Follows the producer (true) or stops following them (false). */
export function useSetFollow(username: string) {
    const queryClient = useQueryClient();
    return useMutation<void, ApiError, boolean>({
        mutationFn: (follow) =>
            apiFetch<void>(`/users/${encodeURIComponent(username)}/follow`, { method: follow ? "PUT" : "DELETE" }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.producer(username) }),
    });
}
