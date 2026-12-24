"use client";

import type { ReactNode } from "react";
import { plural } from "@/lib/format";
import { projectRole, type ProjectRole } from "@/lib/pullRequestPermissions";
import { useCollaborators, useCurrentUser, useProjectActivity, usePullRequests } from "@/lib/queries";
import type { ProjectDetail } from "@/types/project";
import { ProjectPageHeader, ProjectPageHeaderSkeleton } from "./ProjectPageHeader";
import { ProjectTabs, type ProjectTab } from "./ProjectTabs";
import { ShareButton } from "./ShareButton";

/** The signed-in user's role in a project. `pending` until both the user and the collaborators are known. */
export function useProjectRole(project: ProjectDetail | undefined): { role: ProjectRole; pending: boolean; people: string[] } {
    const { data: currentUser, isPending: userPending } = useCurrentUser();
    const collaborators = useCollaborators(project?.id ?? "");
    const owner = project?.owner;
    const names = (collaborators.data ?? []).flatMap((collaborator) => (collaborator.user ? [collaborator.user.username] : []));
    return {
        role: owner ? projectRole(owner.id, currentUser?.id, collaborators.data) : null,
        pending: !project || userPending || collaborators.isPending,
        people: owner ? [...new Set([owner.username, ...names])] : [],
    };
}

/** What every tab of a project shares: its header, then its tabs. */
export function ProjectFrame({ project, active, children }: { project: ProjectDetail; active: ProjectTab; children: ReactNode }) {
    const { role, people } = useProjectRole(project);
    const { data: activity } = useProjectActivity(project.id);
    const { data: pullRequests } = usePullRequests(project.id);
    const waiting = (pullRequests ?? []).filter((pullRequest) => pullRequest.status === "OPEN").length;

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <ProjectPageHeader
                project={project}
                people={people}
                facts={activity ? [plural(activity.total_versions, "version")] : []}
                actions={<ShareButton projectId={project.id} isPublic={project.is_public} />}
            />
            <ProjectTabs projectId={project.id} active={active} showSettings={role === "owner"} waiting={waiting} />
            {children}
        </div>
    );
}

export function ProjectFrameSkeleton() {
    return (
        <div aria-busy="true" aria-label="Chargement du projet" className="mx-auto flex max-w-7xl flex-col gap-8">
            <ProjectPageHeaderSkeleton />
            <div className="h-11 border-b border-line" />
            <div className="h-60 bg-foreground/[0.04]" />
        </div>
    );
}
