"use client";

import { Badge } from "@/components/ui/Badge";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatGrid } from "@/components/ui/StatGrid";
import { StatusLed } from "@/components/ui/StatusLed";
import { formatBytes } from "@/lib/format";
import { useStorageUsage } from "@/lib/queries";
import type { UserProfile } from "@/types/user";
import { Block } from "./Block";

export function IntegrationsTab({ user }: { user: UserProfile }) {
    // From GET /auth/me; an older backend omits it, which reads as not linked.
    const googleLinked = user.linked_providers?.includes("google") ?? false;

    return (
        <Block title="Connected apps" aside="The accounts you sign in with, and the StemHub plugin.">
            <ul className="border border-line">
                <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4">
                    <Badge>Sign-in</Badge>
                    <span className="font-bold">Google</span>
                    <span className="ml-auto">
                        <StatusLed status={googleLinked ? "active" : "idle"} label={googleLinked ? "Linked" : "Not linked"} />
                    </span>
                    <p className="w-full max-w-prose text-sm text-foreground-muted">
                        {googleLinked ? "You can sign in with Google." : `Sign in with Google using ${user.email} to link it.`}
                    </p>
                </li>
                <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <Badge>Plugin</Badge>
                    <span className="font-bold">FL Studio plugin</span>
                    <span className="ml-auto">
                        <StatusLed status="idle" label="Coming soon" />
                    </span>
                    <p className="w-full max-w-prose text-sm text-foreground-muted">
                        The installer is on its way. This page will offer the download as soon as it is ready.
                    </p>
                </li>
            </ul>
        </Block>
    );
}

export function StorageTab() {
    const { data: usage, error, refetch } = useStorageUsage();
    const biggest = Math.max(1, ...(usage?.projects.map((project) => project.size_bytes) ?? []));

    return (
        <div className="flex flex-col">
            <Block title="Storage" aside="Storage is free while StemHub is in beta. No plan, no payment details.">
                {error && <ErrorState error={error} title="Couldn't load your storage" onRetry={() => refetch()} />}
                {!error && !usage && <div aria-hidden="true" className="h-28 bg-foreground/[0.04]" />}
                {usage && (
                    <StatGrid
                        variant="display"
                        minCellWidth="10rem"
                        stats={[
                            { label: "Used by your projects", value: formatBytes(usage.total_bytes) },
                            { label: "Plan", value: "FREE", hint: "During the beta" },
                        ]}
                    />
                )}
            </Block>
            {usage && (
                <Block title="By project" aside="A file used by several versions of a project is counted once.">
                    {usage.projects.length === 0 ? (
                        <p className="text-sm text-foreground-muted">No project yet.</p>
                    ) : (
                        <ul className="border border-line">
                            {usage.projects.map((project) => (
                                <li key={project.id} className="flex flex-col gap-2 border-b border-line px-5 py-3.5 last:border-b-0">
                                    <div className="flex items-baseline justify-between gap-4">
                                        <span title={project.name} className="truncate font-bold">
                                            {project.name}
                                        </span>
                                        <span className="flex shrink-0 items-baseline gap-4 tabular-nums">
                                            <span className="text-xs text-foreground-muted">
                                                {project.file_count === 1 ? "1 file" : `${project.file_count} files`}
                                            </span>
                                            <span className="w-20 text-right text-sm font-bold">{formatBytes(project.size_bytes)}</span>
                                        </span>
                                    </div>
                                    {/* each project's share, against the biggest one */}
                                    <span aria-hidden="true" className="block h-1.5 bg-foreground/[0.06]">
                                        <span className="block h-full bg-accent" style={{ width: `${(project.size_bytes / biggest) * 100}%` }} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Block>
            )}
        </div>
    );
}

export function NotificationsTab() {
    return (
        <Block title="Notifications" aside="Choose what updates you want to receive and where.">
            <div className="flex flex-col gap-2 border border-line px-5 py-4">
                <StatusLed status="idle" label="Coming soon" />
                <p className="max-w-prose text-sm text-foreground-muted">Email and in-app notifications are not available yet. You will be able to choose them here.</p>
            </div>
        </Block>
    );
}
