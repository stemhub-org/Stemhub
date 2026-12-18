import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Corners } from "@/components/ui/Corners";
import { useExploreProducers, useExploreProjects } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { CreatorSort, Producer } from "@/types/explore";
import { CREATOR_SORTS, creatorRankReason } from "../creatorRanking";
import { demoProjects } from "../demo";
import { Panel } from "./Panel";

const HOT = 6;
const TOP = 5;
const SUGGESTED = 3;

/** Public projects as big cards, and producers on the side. */
export function DiscoverTab() {
    const projects = useExploreProjects();
    const [sort, setSort] = useState<CreatorSort>("trending");
    // the suggestions always come from the trending list; the top list follows the switch
    const producersQuery = useExploreProducers();
    const rankedQuery = useExploreProducers(sort);
    const [now] = useState(() => Date.now());
    const producers = named(producersQuery.data);
    const ranked = named(rankedQuery.data);
    // example projects until there is real data, see demo.ts; producers are always real
    const projectsAreExamples = projects.data?.length === 0;
    const hot = projectsAreExamples ? demoProjects(now) : (projects.data ?? []);
    const sortInfo = CREATOR_SORTS.find(({ value }) => value === sort) ?? CREATOR_SORTS[0];

    return (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <Panel
                title="Hot this week"
                aside="Public projects, the most liked first"
                status={projects}
                example={projectsAreExamples}
            >
                {/* each card draws its right and bottom line; the outer ones are clipped so they don't double the frame */}
                <div className="overflow-hidden">
                    <ol className="-mr-px -mb-px grid sm:grid-cols-2 2xl:grid-cols-3">
                        {hot.slice(0, HOT).map((project, index) => (
                            <li key={project.id} className="border-r border-b border-line bg-background">
                                <ProjectCard
                                    href={projectsAreExamples ? undefined : `/projects?id=${project.id}`}
                                    lime={index === 0}
                                    className={cn(
                                        "flex h-full min-h-48 flex-col justify-between gap-6 p-5 transition-colors duration-150",
                                        // the top project gets the Lime, like the first place on a chart
                                        index === 0 && "bg-primary text-primary-foreground",
                                        !projectsAreExamples && (index === 0 ? "hover:bg-primary/90" : "hover:bg-foreground/[0.03]"),
                                    )}
                                >
                                    <div className="flex flex-col gap-3">
                                        <span className="caps-label tabular-nums">#{index + 1}</span>
                                        <span
                                            title={project.name}
                                            className="line-clamp-2 font-display text-2xl font-extrabold break-words uppercase lining-nums"
                                        >
                                            {project.name}
                                        </span>
                                    </div>
                                    <div className="flex items-end justify-between gap-3">
                                        <div className="min-w-0 text-sm">
                                            <p className="truncate font-bold">by {project.owner.username}</p>
                                            {project.category && <p className={cn("truncate", index !== 0 && "text-foreground-muted")}>{project.category}</p>}
                                        </div>
                                        {project.like_count > 0 && (
                                            // turns red under the pointer, like the delete buttons; Ink on the Lime card
                                            <span
                                                className={cn(
                                                    "inline-flex h-6 shrink-0 items-center border px-2 caps-label transition-colors duration-150",
                                                    "hover:border-signal hover:bg-signal hover:text-ink",
                                                    index === 0 ? "border-ink text-ink" : "border-line text-foreground-muted",
                                                )}
                                            >
                                                {project.like_count} likes
                                            </span>
                                        )}
                                    </div>
                                </ProjectCard>
                            </li>
                        ))}
                    </ol>
                </div>
            </Panel>

            <div className="flex min-w-0 flex-col gap-6">
                <Panel
                    title="Top producers"
                    aside={sortInfo.subtitle}
                    actions={
                        <ChoiceChips
                            legend="Rank producers by"
                            hideLegend
                            variant="joined"
                            options={CREATOR_SORTS}
                            value={sort}
                            onChange={setSort}
                        />
                    }
                    status={rankedQuery}
                    isEmpty={ranked.length === 0}
                    empty="No producer with a public project yet."
                >
                    <ol>
                        {ranked.slice(0, TOP).map((producer, index) => (
                            <ProducerRow
                                key={producer.id}
                                producer={producer}
                                rank={index + 1}
                                reason={creatorRankReason(producer, sort)}
                            />
                        ))}
                    </ol>
                </Panel>
                {producers.length > TOP && (
                    <Panel title="Suggested collabs" status={producersQuery}>
                        <ul>
                            {producers.slice(TOP, TOP + SUGGESTED).map((producer) => (
                                <ProducerRow key={producer.id} producer={producer} />
                            ))}
                        </ul>
                    </Panel>
                )}
            </div>
        </div>
    );
}

/** A link to the project, or a plain block for an example that leads nowhere. */
function ProjectCard({ href, lime = false, className, children }: { href?: string; lime?: boolean; className: string; children: ReactNode }) {
    if (!href) return <div className={className}>{children}</div>;
    return (
        <Link href={href} className={cn("group relative", className)}>
            {/* on the Lime card the marks are Ink, so they still show */}
            <Corners reveal className={lime ? "border-ink" : "border-foreground dark:border-primary"} />
            {children}
        </Link>
    );
}

/** An account without a name can't be shown as a producer. */
function named(producers: Producer[] | undefined): Producer[] {
    return producers?.filter((producer) => producer.username.trim()) ?? [];
}

/** `reason` says what the rank is based on; without it, the follower count. */
function ProducerRow({ producer, rank, reason }: { producer: Producer; rank?: number; reason?: string }) {
    const genres = producer.genres?.slice(0, 3).join(" · ");
    return (
        <li className="flex min-h-16 items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
            {rank !== undefined && <span className="w-4 shrink-0 caps-label text-foreground-muted tabular-nums">{rank}</span>}
            <Avatar src={producer.avatar_url} alt={producer.username} name={producer.username} className="size-9 shrink-0 object-cover" />
            <div className="flex min-w-0 flex-col">
                <span title={producer.username} className="truncate text-sm font-bold">
                    {producer.username}
                </span>
                {reason ? (
                    <span className="truncate text-xs text-foreground-muted tabular-nums">{reason}</span>
                ) : producer.follower_count > 0 && (
                    <span className="text-xs text-foreground-muted tabular-nums">
                        {producer.follower_count} {producer.follower_count === 1 ? "follower" : "followers"}
                    </span>
                )}
                {genres && <span className="truncate text-xs text-foreground-muted">{genres}</span>}
            </div>
        </li>
    );
}
