"use client";

import { useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatGrid, type Stat } from "@/components/ui/StatGrid";
import { useAdminStats, useRecentUsers } from "@/lib/admin";
import { RecentSignups } from "./components/RecentSignups";
import { SignupsActivity } from "./components/SignupsActivity";

const shareOf = (part: number, whole: number) => (whole ? part / whole : 0);
const percentOf = (part: number, whole: number) => (whole ? `${Math.round(shareOf(part, whole) * 100)}\u00a0%` : "—");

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
            <ErrorState error={error} title="Impossible de charger les chiffres de la plateforme" onRetry={() => refetch()} className="mx-auto mt-12 max-w-xl" />
        );
    }

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-12">
            <header className="flex flex-col gap-3">
                <p className="caps-label text-foreground-muted">Admin · tout StemHub</p>
                <h1 className="font-display text-title font-extrabold lining-nums uppercase">Plateforme</h1>
            </header>

            {stats ? (
                <div className="flex flex-col gap-6">
                    <StatStrip
                        title="Comptes"
                        stats={[
                            { label: "Utilisateurs", value: stats.total_users, hint: "Toutes les personnes avec un compte", level: 1 },
                            {
                                label: "Actifs",
                                value: stats.active_users,
                                hint: `${percentOf(stats.active_users, stats.total_users)} des utilisateurs`,
                                level: shareOf(stats.active_users, stats.total_users),
                            },
                            {
                                label: "Admins",
                                value: stats.admin_users,
                                hint: "Peuvent ouvrir ces pages",
                                level: shareOf(stats.admin_users, stats.total_users),
                            },
                        ]}
                    />
                    <StatStrip
                        title="Projets"
                        stats={[
                            { label: "Projets", value: stats.total_projects, hint: "Sans compter les supprimés", level: 1 },
                            {
                                label: "Publics",
                                value: stats.public_projects,
                                hint: `${percentOf(stats.public_projects, stats.total_projects)} des projets`,
                                level: shareOf(stats.public_projects, stats.total_projects),
                            },
                            {
                                label: "Privés",
                                value: stats.private_projects,
                                hint: `${percentOf(stats.private_projects, stats.total_projects)} des projets`,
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
