"use client";

import { ProjectPrint } from "@/components/ProjectPrint";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatGrid } from "@/components/ui/StatGrid";
import { genreLabel } from "@/lib/genres";
import { useCurrentUser, useProjects } from "@/lib/queries";
import { ActivityMeter } from "./components/ActivityMeter";

const RECENT = 4;
const EDIT_PROFILE = "/dashboard/settings?tab=profile";

const linkClasses =
    "flex items-center gap-1.5 caps-label text-foreground-muted transition-colors duration-150 hover:text-foreground dark:hover:text-accent";

/** The producer's own page, as others see it. Everything on it is edited in Settings. */
export default function ProfilePage() {
    const { data: user, error, refetch } = useCurrentUser();
    const { data: projects = [] } = useProjects();

    if (error) {
        return <ErrorState error={error} title="Couldn't load your profile" onRetry={() => refetch()} className="mx-auto mt-12 max-w-xl" />;
    }
    if (!user) return <div aria-hidden="true" className="mx-auto h-64 max-w-7xl bg-foreground/[0.04]" />;

    const owned = projects.filter((project) => project.owner_id === user.id);
    const shared = projects.filter((project) => project.owner_id !== user.id);
    const recent = [...projects].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, RECENT);
    const joined = new Date(user.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const website = user.website ? (user.website.startsWith("http") ? user.website : `https://${user.website}`) : null;

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-7">
            <header className="flex flex-wrap items-center gap-x-6 gap-y-4 border-b border-line pb-7">
                <Avatar
                    src={user.avatar_url}
                    alt={user.username}
                    name={user.username}
                    className="size-20 rounded-full shrink-0 object-cover sm:size-28"
                />
                <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
                    {/* the meter underlines the name, three quarters of its width */}
                    <div className="inline-flex max-w-full flex-col gap-3 self-start">
                        <h1 className="font-display text-hero font-extrabold break-words lining-nums uppercase">{user.username}</h1>
                        <ActivityMeter projects={owned} />
                    </div>
                    {user.bio && <p className="max-w-2xl text-foreground-muted">{user.bio}</p>}
                    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground-muted">
                        {user.location && <span>{user.location}</span>}
                        {website && (
                            <a
                                href={website}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-foreground underline underline-offset-4 hover:no-underline"
                            >
                                {user.website?.replace(/^https?:\/\//, "")}
                            </a>
                        )}
                        <span>Joined {joined}</span>
                    </p>
                </div>
                <Link href={EDIT_PROFILE} className={buttonClasses("secondary")}>
                    Edit profile
                </Link>
            </header>

            <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <section aria-labelledby="recent-projects" className="flex min-w-0 flex-col gap-4">
                    <div className="flex items-baseline justify-between gap-4">
                        <h2 id="recent-projects" className="font-display text-2xl font-extrabold lining-nums uppercase">
                            Recent projects
                        </h2>
                        <Link href="/dashboard/projects" className={linkClasses}>
                            All projects
                            <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                    </div>
                    {recent.length === 0 ? (
                        <p className="border border-line p-8 text-foreground-muted">No projects yet. Save in FL Studio and they show up here.</p>
                    ) : (
                        <ul className="grid gap-4 sm:grid-cols-2">
                            {recent.map((project) => (
                                <li key={project.id}>
                                    {/* framed under the pointer, the name turning Lime at night; by day Ink, as Lime vanishes on white */}
                                    <Link
                                        href={`/projects?id=${project.id}`}
                                        className="group flex h-full flex-col gap-3 border border-line p-5 hover:shadow-[inset_0_0_0_2px_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-foreground dark:hover:shadow-[inset_0_0_0_2px_var(--color-lime)]"
                                    >
                                        <ProjectPrint id={project.id} className="profile-print" />
                                        <div className="flex items-center justify-between gap-3">
                                            <Badge tone={project.is_public ? "inverse" : "neutral"}>
                                                {project.is_public ? "Public" : "Private"}
                                            </Badge>
                                            {project.category && (
                                                <span className="truncate text-sm text-foreground-muted">{project.category}</span>
                                            )}
                                        </div>
                                        <p title={project.name} className="truncate text-lg font-bold dark:group-hover:text-accent">
                                            {project.name}
                                        </p>
                                        {project.description && (
                                            <p className="line-clamp-2 text-sm text-foreground-muted">{project.description}</p>
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <aside className="flex min-w-0 flex-col gap-6">
                    <StatGrid
                        variant="display"
                        minCellWidth="8rem"
                        stats={[
                            { label: "Projects", value: owned.length },
                            { label: "Collaborations", value: shared.length },
                        ]}
                    />
                    <section aria-labelledby="production-styles" className="flex flex-col gap-4 border border-line p-5">
                        <div className="flex items-baseline justify-between gap-4">
                            <h2 id="production-styles" className="caps-label text-foreground-muted">
                                Production styles
                            </h2>
                            <Link href={EDIT_PROFILE} className={linkClasses}>
                                Edit
                            </Link>
                        </div>
                        {user.genres && user.genres.length > 0 ? (
                            <ul className="flex flex-wrap gap-2">
                                {user.genres.map((genre) => (
                                    <li key={genre} className="flex h-8 items-center border border-line px-3 caps-label">
                                        {genreLabel(genre)}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-sm text-foreground-muted">No style picked yet.</p>
                        )}
                    </section>
                </aside>
            </div>
        </div>
    );
}
