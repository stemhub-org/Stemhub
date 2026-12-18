"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/ui/ErrorState";
import { useCurrentUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { AccountTab } from "./components/AccountTab";
import { IntegrationsTab, NotificationsTab, StorageTab } from "./components/InfoTabs";
import { ProfileTab } from "./components/ProfileTab";

const TABS = [
    { id: "profile", label: "Profile" },
    { id: "account", label: "Account" },
    { id: "integrations", label: "Connected apps" },
    { id: "storage", label: "Storage" },
    { id: "notifications", label: "Notifications" },
] as const;

type Tab = (typeof TABS)[number]["id"];

const isTab = (value: string | null): value is Tab => TABS.some(({ id }) => id === value);

export default function SettingsPage() {
    return (
        <Suspense fallback={<div aria-hidden="true" className="mx-auto h-96 max-w-7xl bg-foreground/[0.04]" />}>
            <Settings />
        </Suspense>
    );
}

function Settings() {
    const router = useRouter();
    const pathname = usePathname();
    const requested = useSearchParams().get("tab");
    const tab: Tab = isTab(requested) ? requested : "profile";
    const { data: user, error, refetch } = useCurrentUser();

    if (error) {
        return <ErrorState error={error} title="Couldn't load your settings" onRetry={() => refetch()} className="mx-auto mt-12 max-w-xl" />;
    }

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-12">
            <header className="flex flex-col gap-3">
                <p className="caps-label text-foreground-muted">Your account</p>
                <h1 className="font-display text-title font-extrabold lining-nums uppercase">Settings</h1>
            </header>

            <div className="grid items-start gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
                {/* the section is kept in the URL, so a link can open it and a reload stays on it */}
                <nav aria-label="Settings" className="flex overflow-x-auto border-b border-line [scrollbar-width:none] lg:sticky lg:top-24 lg:flex-col lg:border-b-0">
                    {TABS.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            aria-current={tab === id ? "page" : undefined}
                            onClick={() => router.replace(`${pathname}?tab=${id}`, { scroll: false })}
                            className={cn(
                                "flex h-11 shrink-0 items-center justify-between gap-3 px-4 text-sm transition-colors duration-150",
                                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                                tab === id ? "bg-foreground/[0.06] font-bold text-foreground" : "text-foreground-muted hover:text-foreground",
                            )}
                        >
                            {label}
                            {tab === id && <span aria-hidden="true" className="hidden size-2 lime-marker lg:block" />}
                        </button>
                    ))}
                </nav>

                <div className="min-w-0">
                    {!user && <div aria-hidden="true" className="h-96 bg-foreground/[0.04]" />}
                    {user && tab === "profile" && <ProfileTab key={user.id} user={user} />}
                    {user && tab === "account" && <AccountTab user={user} />}
                    {user && tab === "integrations" && <IntegrationsTab user={user} />}
                    {user && tab === "storage" && <StorageTab />}
                    {user && tab === "notifications" && <NotificationsTab />}
                </div>
            </div>
        </div>
    );
}
