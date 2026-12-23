"use client";

import { useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatGrid, type Stat } from "@/components/ui/StatGrid";
import { useAdminStats, useRecentUsers } from "@/lib/admin";
import { RecentSignups } from "./components/RecentSignups";
import { SignupsActivity } from "./components/SignupsActivity";

const shareOf = (part: number, whole: number) => (whole ? part / whole : 0);
const percentOf = (part: number, whole: number) => (whole ? `${Math.round(shareOf(part, whole) * 100)}%` : "—");

/** Three figures as console channels; each meter shows the share of the first one. */
function StatStrip({ title, stats }: { title: string; stats: Stat[] }) {
    return (
        <section aria-label={title} className="flex flex-col gap-3">
            <h2 className="caps-label text-foreground-muted">{title}</h2>
            <StatGrid variant="flat" minCellWidth="14rem" stats={stats} />
        </section>
    );
}

export default function AdminPlatformPage() {
    const { data: stats, error, refetch } = useAdminStats();
    const { data: recentUsers } = useRecentUsers();
    // read once, so "New" and "2h ago" agree for the whole list
    const [now] = useState(() => Date.now());

    if (error) {
        return (
            <ErrorState error={error} title="Couldn't load the platform figures" onRetry={() => refetch()} className="mx-auto mt-12 max-w-xl" />
        );
    }

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-12">
            <header className="flex flex-col gap-3">
                <p className="caps-label text-foreground-muted">Admin · the whole of StemHub</p>
                <h1 className="font-display text-title font-extrabold lining-nums uppercase">Platform</h1>
            </header>

            {stats ? (
                <div className="flex flex-col gap-6">
                    <StatStrip
                        title="Accounts"
                        stats={[
                            { label: "Users", value: stats.total_users, hint: "Everyone with an account", level: 1 },
                            {
                                label: "Active",
                                value: stats.active_users,
                                hint: `${percentOf(stats.active_users, stats.total_users)} of all users`,
                                level: shareOf(stats.active_users, stats.total_users),
                            },
                            {
                                label: "Admins",
                                value: stats.admin_users,
                                hint: "Can open these pages",
                                level: shareOf(stats.admin_users, stats.total_users),
                            },
                        ]}
                    />
                    <StatStrip
                        title="Projects"
                        stats={[
                            { label: "Projects", value: stats.total_projects, hint: "Not counting deleted ones", level: 1 },
                            {
                                label: "Public",
                                value: stats.public_projects,
                                hint: `${percentOf(stats.public_projects, stats.total_projects)} of all projects`,
                                level: shareOf(stats.public_projects, stats.total_projects),
                            },
                            {
                                label: "Private",
                                value: stats.private_projects,
                                hint: `${percentOf(stats.private_projects, stats.total_projects)} of all projects`,
                                level: shareOf(stats.private_projects, stats.total_projects),
                            },
                        ]}
                    />
                </div>
            ) : (
                <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />
            )}

            <div className="grid items-start gap-6 xl:grid-cols-2">
                {stats ? (
                    <SignupsActivity days={stats.signups_last_30_days} />
                ) : (
                    <div aria-hidden="true" className="h-40 bg-foreground/[0.04]" />
                )}
                {recentUsers ? (
                    <RecentSignups users={recentUsers} now={now} />
                ) : (
                    <div aria-hidden="true" className="h-72 bg-foreground/[0.04]" />
                )}
            </div>
        </div>
    );
}
