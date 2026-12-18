"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { ErrorState } from "@/components/ui/ErrorState";
import { projectRole } from "@/lib/pullRequestPermissions";
import { useCollaborators, usePullRequests } from "@/lib/queries";
import type { Branch } from "@/types/project";
import type { PullRequestStatus } from "@/types/pullRequest";
import { NewPullRequestDialog } from "./NewPullRequestForm";
import { PullRequestList } from "./PullRequestList";

interface PullRequestsTabProps {
    projectId: string;
    ownerId: string;
    currentUserId: string | null;
    /** The project's live branches. */
    branches: Branch[];
}

type Filter = PullRequestStatus | "ALL";

const FILTER_LABELS: Record<Filter, string> = { OPEN: "Waiting", MERGED: "Accepted", CLOSED: "Declined", ALL: "All" };

const EMPTY: Record<Filter, string> = {
    OPEN: "Nothing waiting for review.",
    MERGED: "No proposal accepted yet.",
    CLOSED: "No proposal declined.",
    ALL: "",
};

/** The project's proposals (pull requests): owners, Admins and Editors can send one. */
export function PullRequestsTab({ projectId, ownerId, currentUserId, branches }: PullRequestsTabProps) {
    const router = useRouter();
    const { data: collaborators } = useCollaborators(projectId);
    const pullRequests = usePullRequests(projectId);
    const [filter, setFilter] = useState<Filter>("OPEN");
    const [proposing, setProposing] = useState(false);
    const role = projectRole(ownerId, currentUserId ?? undefined, collaborators);
    const canPropose = role === "owner" || role === "Admin" || role === "Editor";

    const all = pullRequests.data ?? [];
    const count = (status: Filter) => (status === "ALL" ? all.length : all.filter((pr) => pr.status === status).length);
    const filters = (["OPEN", "MERGED", "CLOSED", "ALL"] as const).map((value) => ({
        value,
        label: `${FILTER_LABELS[value]} ${count(value)}`,
    }));
    const shown = filter === "ALL" ? all : all.filter((pr) => pr.status === filter);

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <ChoiceChips legend="Show" hideLegend variant="joined" options={filters} value={filter} onChange={setFilter} />
                {canPropose && (
                    <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => setProposing(true)}>
                        Propose a variation
                    </Button>
                )}
            </div>

            {pullRequests.isPending && <div aria-hidden="true" className="h-48 bg-foreground/[0.04]" />}
            {pullRequests.isError && (
                <ErrorState title="Couldn't load the proposals" error={pullRequests.error} onRetry={() => void pullRequests.refetch()} />
            )}
            {pullRequests.data && all.length === 0 && (
                <section className="flex flex-col items-start gap-3 border border-line p-8">
                    <p className="text-lg font-bold">No proposals yet.</p>
                    <p className="max-w-md text-foreground-muted">
                        Try an idea on its own variation, then propose it here. The owner listens to the changes and brings it into the Original Mix.
                    </p>
                </section>
            )}
            {all.length > 0 && shown.length === 0 && <p className="border border-line p-8 text-foreground-muted">{EMPTY[filter]}</p>}
            {shown.length > 0 && <PullRequestList projectId={projectId} pullRequests={shown} />}

            <NewPullRequestDialog
                open={proposing}
                onClose={() => setProposing(false)}
                projectId={projectId}
                branches={branches}
                onCreated={(created) => router.push(`/projects/pull-requests?id=${projectId}&pr=${created.id}`)}
            />
        </div>
    );
}
