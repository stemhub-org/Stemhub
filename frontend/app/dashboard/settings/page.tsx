"use client";

import { UserRound, ShieldCheck, Blocks, HardDrive, Bell, ChevronRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useHydrated } from "@/lib/useHydrated";
import { Selection } from "@/components/StudioMotion";
import { SectionHeading } from "@/components/SectionHeading";
import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/ui/ErrorState";
import { useCurrentUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { AccountTab } from "./components/AccountTab";
import { IntegrationsTab, NotificationsTab, StorageTab } from "./components/InfoTabs";
import { ProfileTab } from "./components/ProfileTab";

const TABS = [
    { id: "profile", label: "Profil", icon: UserRound },
    { id: "account", label: "Compte", icon: ShieldCheck },
    { id: "integrations", label: "Intégrations", icon: Blocks },
    { id: "storage", label: "Stockage", icon: HardDrive },
    { id: "notifications", label: "Notifications", icon: Bell },
] as const;

type Tab = (typeof TABS)[number]["id"];

const isTab = (value: string | null): value is Tab => TABS.some(({ id }) => id === value);

export default function SettingsPage() {
    return (
        <Suspense fallback={<div aria-hidden="true" className="mx-auto h-96 max-w-5xl bg-foreground/[0.04]" />}>
            <Settings />
        </Suspense>
    );
}

function Settings() {
    const router = useRouter();
    const pathname = usePathname();
    const requested = useSearchParams().get("tab");
    const tab: Tab = isTab(requested) ? requested : "profile";
    const { data, error, refetch } = useCurrentUser();
    const ready = useHydrated();
    const user = ready ? data : undefined;

    if (ready && error) {
        return <ErrorState error={error} title="Impossible de charger tes réglages" onRetry={() => refetch()} className="mx-auto mt-12 max-w-xl" />;
    }

    return (
        <div className="mx-auto flex max-w-5xl flex-col gap-8">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <SectionHeading lead="Tes" accent="réglages" />
                <Link href="/dashboard/profile" className="profile-jump">
                    Voir le profil <ArrowUpRight size={15} />
                </Link>
            </header>

            <div className="grid items-start gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
                {/* the section is kept in the URL, so a link can open it and a reload stays on it */}
                <nav aria-label="Réglages" className="settings-nav preference-rail">
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            aria-current={tab === id ? "page" : undefined}
                            onClick={() => router.replace(`${pathname}?tab=${id}`, { scroll: false })}
                            className={cn(
                                "flex h-11 shrink-0 items-center justify-between gap-3 px-4 text-sm transition-colors duration-150",
                                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                                tab === id ? "font-semibold text-foreground" : "text-foreground-muted hover:text-foreground",
                            )}
                        >
                            <Icon size={17} strokeWidth={1.7} />
                            {label}
                            <ChevronRight size={14} className="ml-auto hidden lg:block" />
                            {tab === id && <Selection group="settings-tab" />}
                        </button>
                    ))}
                </nav>

                <div key={tab} className="settings-fields personal-settings min-w-0">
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
