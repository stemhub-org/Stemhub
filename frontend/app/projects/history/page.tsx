"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { ErrorState } from "@/components/ui/ErrorState";
import { useBranchesDiffHistory, useCurrentUser, useProjectActivity, usePullRequests, useProjectSummary } from "@/lib/queries";
import { ProjectPageHeader, ProjectPageHeaderSkeleton } from "../components/ProjectPageHeader";
import { ProjectTabs } from "../components/ProjectTabs";
import type { Zoom } from "./arrangement";
import { ArrangementView, type HistoryLane } from "./components/ArrangementView";
import { BranchVersions } from "./components/BranchVersions";
import { VersionDetail } from "./components/VersionDetail";
import { branchDisplayName, MAIN_BRANCH, variationCountLabel } from "@/lib/branchName";

const ZOOMS = [
    { value: "days", label: "Days" },
    { value: "weeks", label: "Weeks" },
] as const;

function PageSkeleton() {
    return (
        <div aria-hidden="true" className="mx-auto flex max-w-7xl flex-col gap-12">
            <div className="flex flex-col gap-8">
                <ProjectPageHeaderSkeleton />
                <div className="h-11 border-b border-line" />
            </div>
            <div className="h-72 bg-foreground/[0.04]" />
        </div>
    );
}

function ProjectHistoryContent() {
    const searchParams = useSearchParams();
    const projectId = searchParams.get("id");
    if (!projectId) {
        return <ErrorState title="Couldn't load the history" error={new Error("No project ID provided.")} className="mx-auto mt-16 max-w-md" />;
    }
    return (
        <ProjectHistory
            key={searchParams.toString()}
            initialVersion={searchParams.get("version_id")}
            projectId={projectId}
            requestedBranchId={searchParams.get("branch_id")}
        />
    );
}

function ProjectHistory({
    projectId,
    requestedBranchId,
    initialVersion,
}: {
    initialVersion: string | null;
    projectId: string;
    requestedBranchId: string | null;
}) {
    const summaryQuery = useProjectSummary(projectId, requestedBranchId);
    const { data: currentUser } = useCurrentUser();
    const { data: activity } = useProjectActivity(projectId);
    const { data: pullRequests } = usePullRequests(projectId);
    const [zoom, setZoom] = useState<Zoom>("days");
    const [chosenId, setChosenId] = useState<string | null>(initialVersion);

    // main on top, then the other branches in the order they were made
    const branches = [...(summaryQuery.data?.summary.branches ?? [])].sort(
        (a, b) => Number(b.name === MAIN_BRANCH) - Number(a.name === MAIN_BRANCH) || a.created_at.localeCompare(b.created_at),
    );
    const histories = useBranchesDiffHistory(branches.map((branch) => branch.id));

    if (summaryQuery.isPending) return <PageSkeleton />;
    if (summaryQuery.isError) {
        return (
            <ErrorState
                title="Couldn't load the history"
                error={summaryQuery.error}
                onRetry={() => summaryQuery.refetch()}
                className="mx-auto mt-16 max-w-md"
            />
        );
    }

    const lanes: HistoryLane[] = branches.map((branch, index) => {
        const query = histories[index];
        const entries = query.data;
        return {
            branch,
            versions: entries?.map((entry, position) => ({ entry, label: `V${entries.length - position}` })),
            error: query.isError ? query.error : undefined,
            onRetry: () => void query.refetch(),
            hasOpenPullRequest: Boolean(pullRequests?.some((pr) => pr.status === "OPEN" && pr.source_branch_id === branch.id)),
        };
    });
    const allVersions = lanes.flatMap((lane) => (lane.versions ?? []).map((version) => ({ version, lane })));

    // until something is picked: the newest version of the branch asked for in the URL, else the newest one
    const requestedLane = lanes.find((lane) => lane.branch.id === requestedBranchId) ?? lanes[0];
    const newest = [...allVersions].sort((a, b) => b.version.entry.version.created_at.localeCompare(a.version.entry.version.created_at))[0];
    const fallback = requestedLane?.versions?.[0] ? { version: requestedLane.versions[0], lane: requestedLane } : newest;
    const selected = allVersions.find(({ version }) => version.entry.version.id === chosenId) ?? fallback;
    const selectedId = selected?.version.entry.version.id ?? null;

    const loading = lanes.some((lane) => !lane.versions && !lane.error);
    const { project } = summaryQuery.data.summary;
    const comparedTo = selected?.lane.versions?.find(({ entry }) => entry.version.id === selected.version.entry.compared_to_version_id);

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <ProjectPageHeader
                projectId={projectId}
                ownerUsername={project.owner.username}
                projectName={project.name}
                branchName={selected?.lane.branch.name ?? requestedLane?.branch.name ?? MAIN_BRANCH}
                description={project.description || ""}
                versionCount={activity?.total_versions}
            />
            <ProjectTabs projectId={projectId} active="history" showSettings={currentUser?.id === project.owner.id} />

            {!loading && allVersions.length === 0 ? (
                <section className="flex flex-col items-start gap-3 border border-line p-8">
                    <p className="text-lg font-bold">No versions yet.</p>
                    <p className="max-w-md text-foreground-muted">
                        Save from the StemHub plugin in FL Studio: each version shows up here, on its variation.
                    </p>
                </section>
            ) : (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="caps-label text-foreground-muted tabular-nums">
                            {variationCountLabel(lanes.map((lane) => lane.branch.name))} · {allVersions.length}{" "}
                            {allVersions.length === 1 ? "version" : "versions"}
                        </p>
                        <ChoiceChips legend="Zoom" hideLegend variant="joined" options={ZOOMS} value={zoom} onChange={setZoom} />
                    </div>
                    <ArrangementView projectId={projectId} lanes={lanes} zoom={zoom} selectedId={selectedId} onSelect={setChosenId} />
                </div>
            )}

            {selected && (
                <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <VersionDetail key={selectedId} version={selected.version} branchName={selected.lane.branch.name} comparedToLabel={comparedTo?.label} />
                    <BranchVersions
                        branchName={branchDisplayName(selected.lane.branch.name)}
                        versions={selected.lane.versions ?? []}
                        selectedId={selectedId}
                        onSelect={setChosenId}
                    />
                </div>
            )}
        </div>
    );
}

export default function ProjectHistoryPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <ProjectHistoryContent />
        </Suspense>
    );
}
