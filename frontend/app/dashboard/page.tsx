"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { useProjectsActivitySince } from "@/lib/activityFeed";
import { useCurrentUser, useProjects, useProjectsActivity } from "@/lib/queries";
import { recentProjectIds } from "@/lib/recentProjects";
import { lastSessionAt, rememberSession, sessionStart, startOfWeek, timelineLanes, weekRecap } from "@/lib/session";
import { sessionOf } from "@/lib/time";
import { useHydrated } from "@/lib/useHydrated";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import NewProjectModal from "@/components/NewProjectModal";
import { ContinueCard } from "./components/ContinueCard";
import { FirstSteps } from "./components/FirstSteps";
import { ProposalTickets } from "./components/ProposalTickets";
import { SessionTimeline } from "./components/SessionTimeline";
import { StudioActivity } from "./components/StudioActivity";
import { WeekRecap } from "./components/WeekRecap";

// one request chain per project, so only the most recent ones
const MAX_PROJECTS = 12;
const MAX_LANES = 6;

/** "yesterday at 18:30", "today at 09:10", or "Dec 3" further back. */
function whenOf(date: Date, now: Date): string {
    const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === now.toDateString()) return `today at ${time}`;
    if (date.toDateString() === yesterday.toDateString()) return `yesterday at ${time}`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function DashboardPage() {
    const userQuery = useCurrentUser();
    const projectsQuery = useProjects();
    // the last visit and the last opened project live in this browser only, so they're read after hydration
    const hydrated = useHydrated();
    const [now] = useState(() => new Date());
    const previousSession = useMemo(() => (hydrated ? lastSessionAt() : null), [hydrated]);
    const [showNewProject, setShowNewProject] = useState(false);

    useEffect(() => {
        if (hydrated) rememberSession(new Date());
    }, [hydrated]);

    const user = userQuery.data;
    const projects = projectsQuery.data;
    const recent = [...(projects ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, MAX_PROJECTS);
    const owned = projects?.filter((project) => project.owner_id === user?.id) ?? [];
    const since = sessionStart(previousSession, now);
    const weekStart = startOfWeek(now);
    const readFrom = since < weekStart ? since : weekStart;

    const feedQueries = useProjectsActivitySince(hydrated ? recent.map((project) => project.id) : [], readFrom);
    const statsQueries = useProjectsActivity(recent.map((project) => project.id));
    const feedsReady = hydrated && projects !== undefined && feedQueries.every((query) => query.isSuccess);
    const feeds = feedsReady ? recent.map((project, index) => ({ projectId: project.id, items: feedQueries[index].data ?? [] })) : undefined;
    const lanes = feeds && timelineLanes(feeds, since, MAX_LANES);
    const recap = feeds && weekRecap(feeds, weekStart);
    const statsReady = projects !== undefined && statsQueries.every((query) => query.isSuccess);
    const everSaved = statsQueries.some((query) => query.data?.daily_activity.some((day) => day.count > 0));
    const lastOpenedId = hydrated ? recentProjectIds().find((id) => projects?.some((project) => project.id === id)) : undefined;
    const lastOpened = projects?.find((project) => project.id === lastOpenedId);
    const projectNames = useMemo(() => new Map((projects ?? []).map((project) => [project.id, project.name])), [projects]);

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

    let intro = "Your studio, since your last session.";
    if (lanes && lanes.length === 0) intro = `Nothing new since ${whenOf(since, now)}.`;
    else if (lanes) {
        const saved = lanes.flatMap((lane) => lane.items).filter((item) => item.type === "version_saved").length;
        intro = `Since ${whenOf(since, now)}: ${saved} ${saved === 1 ? "version" : "versions"} saved on ${lanes.length} ${lanes.length === 1 ? "project" : "projects"}.`;
    }

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <header className="flex flex-col gap-6">
                <div className="min-w-0">
                    <p className="caps-label text-foreground-muted">
                        {user ? user.username : <span aria-label="Loading" className="inline-block h-3 w-24 bg-foreground/10" />}
                    </p>
                    {/* the user's clock, so it's only known after hydration */}
                    <h1 className="mt-3 font-display text-title font-extrabold lining-nums uppercase">
                        {hydrated ? sessionOf(now.getHours()) : <span className="inline-block w-[5em]" />}{" "}
                        <span className="inline-block -rotate-2 bg-primary px-[0.12em] text-primary-foreground">Session</span>
                    </h1>
                    <p className="mt-3 text-foreground-muted">{intro}</p>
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

            <WeekRecap recap={recap} weekStart={weekStart} />

            {!projects && <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />}
            {projects?.length === 0 && <FirstSteps />}
            {projects && projects.length > 0 && (
                <>
                    <div className={lastOpened ? "grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]" : "grid"}>
                        <ProposalTickets projects={owned} />
                        {lastOpened && <ContinueCard project={lastOpened} />}
                    </div>
                    {statsReady && !everSaved && <FirstSteps />}
                    <SessionTimeline lanes={lanes} projectNames={projectNames} since={since} now={now} />
                    <StudioActivity projects={projects} />
                </>
            )}

            <NewProjectModal open={showNewProject} onClose={() => setShowNewProject(false)} />
        </div>
    );
}
