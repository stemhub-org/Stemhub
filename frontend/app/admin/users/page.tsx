"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { plural } from "@/lib/format";
import { ADMIN_PAGE_SIZE, useAdminStats, useAdminUsers } from "@/lib/admin";
import { useCurrentUser } from "@/lib/queries";
import { UsersTable } from "./components/UsersTable";

export default function AdminUsersPage() {
    const [page, setPage] = useState(0);
    const [query, setQuery] = useState("");
    const { data: users, error, refetch } = useAdminUsers(page);
    const { data: stats } = useAdminStats();
    const { data: me } = useCurrentUser();

    const needle = query.trim().toLowerCase();
    const shown = users?.filter((user) => !needle || user.username.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle));

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-12">
            <header className="flex flex-wrap items-end justify-between gap-6">
                <div className="flex flex-col gap-3">
                    <p className="caps-label tabular-nums text-foreground-muted">
                        {stats ? plural(stats.total_users, "compte") : "Comptes"}
                    </p>
                    <h1 className="font-display text-title font-extrabold lining-nums uppercase">Utilisateurs</h1>
                </div>
                <label className="relative block w-full sm:w-80">
                    <span className="sr-only">Trouver un utilisateur</span>
                    <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
                    <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom ou email" className="pl-9" />
                </label>
            </header>

            {error && <ErrorState error={error} title="Impossible de charger les comptes" onRetry={() => refetch()} />}
            {!error && !shown && <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />}
            {shown && me && shown.length > 0 && <UsersTable users={shown} currentUserId={me.id} />}
            {shown && shown.length === 0 && (
                <p className="border border-line p-8 text-foreground-muted">
                    {/* the search only looks through the page on screen, the API has no search */}
                    {needle ? `Aucun compte ne correspond à «\u00a0${query.trim()}\u00a0» sur cette page.` : "Pas encore de compte."}
                </p>
            )}

            {users && (
                <Pagination
                    page={page}
                    hasNext={users.length === ADMIN_PAGE_SIZE}
                    pageCount={stats && Math.max(1, Math.ceil(stats.total_users / ADMIN_PAGE_SIZE))}
                    onChange={setPage}
                />
            )}
        </div>
    );
}
