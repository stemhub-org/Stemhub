"use client";

import type { ContributorStats } from "@/types/project";

interface TopContributorsProps {
    contributors: ContributorStats[];
}

export function TopContributors({ contributors }: TopContributorsProps) {
    const maxVersions = Math.max(1, ...contributors.map((c) => c.versions));

    return (
        <section aria-labelledby="top-contributors" className="border border-line">
            <h2 id="top-contributors" className="border-b border-line px-5 py-4 text-lg font-bold">
                Top contributors
            </h2>
            {contributors.length === 0 ? (
                <p className="px-5 py-6 text-sm text-foreground-muted">No contributors yet.</p>
            ) : (
                <ul role="list">
                    {contributors.map((contributor) => (
                        <li key={contributor.user_id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
                            <span
                                aria-hidden="true"
                                className="flex size-8 shrink-0 items-center justify-center bg-foreground text-[10px] font-extrabold text-background"
                            >
                                {contributor.initials}
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">{contributor.username}</p>
                                <div aria-hidden="true" className="mt-1.5 h-1 bg-foreground/10">
                                    <div className="h-full bg-accent" style={{ width: `${(contributor.versions / maxVersions) * 100}%` }} />
                                </div>
                            </div>
                            <span className="shrink-0 text-sm tabular-nums text-foreground-muted">
                                {contributor.versions} {contributor.versions === 1 ? "version" : "versions"}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
