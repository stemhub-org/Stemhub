"use client";

import Link from "next/link";
import { UserCheck, UserPlus } from "lucide-react";
import { ProjectPrint } from "@/components/ProjectPrint";
import { useToast } from "@/components/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { errorMessage } from "@/lib/api";
import { categoryLabel } from "@/lib/categories";
import { useProducer, useProducerProjects, useSetFollow } from "@/lib/queries";
import type { ProjectSummaryResponse } from "@/types/project";
import { ProjectAudioPlayer } from "./ProjectAudioPlayer";
import { ShareButton } from "./ShareButton";

const SHOWN_PROJECTS = 3;

function FollowButton({ username }: { username: string }) {
    const toast = useToast();
    const { data: producer } = useProducer(username);
    const setFollow = useSetFollow(username);
    if (!producer) return null;

    const following = producer.is_following;
    return (
        <Button
            variant={following ? "secondary" : "primary"}
            loading={setFollow.isPending}
            icon={following ? <UserCheck size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
            onClick={() =>
                setFollow.mutate(!following, { onError: (error) => toast.error(errorMessage(error, "Impossible de modifier ton abonnement.")) })
            }
        >
            {following ? `Ne plus suivre ${username}` : `Suivre ${username}`}
        </Button>
    );
}

/** "a", "a et b", "a, b et c" */
const joinNames = (names: string[]) => names.join(", ").replace(/, ([^,]*)$/, " et $1");

/** A public project seen by someone who doesn't work on it: the song and who makes it, no working tabs. */
export function PublicProject({ summary, people }: { summary: ProjectSummaryResponse; people: string[] }) {
    const { project } = summary;
    const [owner, ...others] = people;
    const { data: projects } = useProducerProjects(owner);
    const more = (projects ?? []).filter((other) => other.id !== project.id).slice(0, SHOWN_PROJECTS);
    const likes = projects?.find((other) => other.id === project.id)?.like_count ?? 0;

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
            <header className="project-head public">
                <ProjectPrint className="project-cover" id={project.id} />
                <div className="flex min-w-0 flex-1 flex-col items-start gap-4">
                    <h1 className="project-title">{project.name}</h1>
                    <div className="flex items-center gap-3">
                        <Avatar alt="" name={owner} className="size-8 rounded-full" />
                        <p className="text-[13px]">
                            <strong className="block">{owner}</strong>
                            {others.length > 0 && <span className="text-foreground-muted">avec {joinNames(others)}</span>}
                        </p>
                    </div>
                    {project.description && <p className="project-about">{project.description}</p>}
                    <p className="project-meta">{[categoryLabel(project.category), ...(likes > 0 ? [`${likes}\u00a0j’aime`] : [])].join(" · ")}</p>
                    <div className="flex flex-wrap gap-2">
                        <FollowButton username={owner} />
                        <ShareButton projectId={project.id} isPublic variant="ghost" />
                    </div>
                </div>
            </header>
            <ProjectAudioPlayer projectId={project.id} projectName={project.name} hasPreview={summary.has_preview} />
            {more.length > 0 && (
                <section aria-labelledby="more-projects">
                    <h2 id="more-projects" className="project-subtitle">
                        Aussi de {owner}
                    </h2>
                    <ul className="more-projects">
                        {more.map((other) => (
                            <li key={other.id}>
                                <Link href={`/projects?id=${other.id}`}>
                                    <ProjectPrint id={other.id} />
                                    <span className="flex items-center justify-between gap-3">
                                        <Badge>Public</Badge>
                                        <span className="text-foreground-muted">{categoryLabel(other.category)}</span>
                                    </span>
                                    <strong>{other.name}</strong>
                                    {other.description && <span className="line-clamp-2 text-foreground-muted">{other.description}</span>}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
