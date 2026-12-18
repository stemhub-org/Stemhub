"use client";

import Link from "next/link";
import { ExitIcon, KeyIcon } from "@/components/StudioIcons";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { Avatar } from "@/components/ui/Avatar";
import { StepGrid } from "@/components/ui/StepGrid";
import { formatBytes } from "@/lib/format";
import { useCurrentUser, useStorageUsage } from "@/lib/queries";
import { useLogout } from "@/lib/useLogout";
import { cn } from "@/lib/utils";

const rowClasses = cn(
    "flex h-11 w-full items-center gap-3 border-t border-line px-3 text-nav font-bold uppercase text-foreground-muted",
    "transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground",
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
);
// leaving the page lights up Lime at night, like the arrow links
const exitClasses = `${rowClasses} dark:hover:text-accent`;
const iconClasses = "flex size-7 shrink-0 items-center justify-center text-foreground dark:text-primary";

/** Profile, admin, storage, theme and log out, behind the avatar. */
export function AccountMenu({ inAdmin, onNavigate }: { inAdmin: boolean; onNavigate?: () => void }) {
    const { data: user } = useCurrentUser();
    const username = user?.username || "Producer";

    return (
        <div className="flex flex-col">
            <div className="flex items-center gap-3 p-4">
                {user ? (
                    <Avatar src={user.avatar_url} alt="" name={username} className="size-9 object-cover" />
                ) : (
                    <span aria-hidden="true" className="size-9 bg-foreground/10" />
                )}
                <div className="min-w-0">
                    <p className="truncate font-bold text-foreground">{username}</p>
                    <p className="caps-label text-foreground-muted">Beta</p>
                </div>
            </div>
            <Link href="/dashboard/profile" onClick={onNavigate} className={rowClasses}>
                <span className={iconClasses}>
                    <ProfileIcon />
                </span>
                Profile
            </Link>
            {/* in admin, the bar's mode switch leads back to the studio */}
            {!inAdmin && user?.is_admin && (
                <Link href="/admin" onClick={onNavigate} className={rowClasses}>
                    <span className={iconClasses}>
                        <KeyIcon />
                    </span>
                    Admin
                </Link>
            )}
            <Storage />
            <ThemeSwitch className="border-t border-line px-3 py-3.5" />
            <LogOut />
        </div>
    );
}

/** The real space the user's projects take (no plan or quota exists yet). */
function Storage() {
    const { data: usage } = useStorageUsage();
    // no quota yet: the meter only shows that something is stored, a step per started gigabyte
    const steps = Array.from({ length: 16 }, (_, index) => (usage && index < Math.ceil(usage.total_bytes / 1024 ** 3) ? 3 : 0));

    return (
        <div className="flex flex-col gap-2 border-t border-line px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
                <p className="caps-label text-foreground-muted">Storage</p>
                {usage && <p className="text-xs text-foreground-muted tabular-nums">{formatBytes(usage.total_bytes)} used</p>}
            </div>
            <div aria-hidden="true">
                <StepGrid steps={steps} shape="bar" label="" />
            </div>
            <p className="text-xs text-foreground-muted">Free during the beta</p>
        </div>
    );
}

function LogOut() {
    const handleLogout = useLogout();
    return (
        <button type="button" onClick={handleLogout} className={exitClasses}>
            <span className={iconClasses}>
                <ExitIcon />
            </span>
            Log out
        </button>
    );
}

/** A head over shoulders, drawn like the other studio icons. */
function ProfileIcon() {
    return (
        <svg width={18} height={18} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" aria-hidden="true">
            <rect x="5.75" y="2.75" width="6.5" height="6.5" />
            <path d="M2.75 16v-3.25h12.5V16" />
        </svg>
    );
}

/** The account in one line, for the phone menu: profile, theme and log out. */
export function AccountStrip({ onNavigate }: { onNavigate?: () => void }) {
    const { data: user } = useCurrentUser();
    const username = user?.username || "Producer";
    const handleLogout = useLogout();

    return (
        <div className="flex items-center gap-2 border-t border-line p-2">
            <Link
                href="/dashboard/profile"
                onClick={onNavigate}
                className="flex min-w-0 flex-1 items-center gap-3 p-2 hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
            >
                {user ? (
                    <Avatar src={user.avatar_url} alt="" name={username} className="size-8 shrink-0 object-cover" />
                ) : (
                    <span aria-hidden="true" className="size-8 shrink-0 bg-foreground/10" />
                )}
                <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-foreground">{username}</span>
                    <span className="block caps-label text-foreground-muted">Profile</span>
                </span>
            </Link>
            <ThemeSwitch compact className="gap-1" />
            <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                title="Log out"
                className="flex size-11 shrink-0 items-center justify-center text-foreground-muted transition-colors hover:text-foreground dark:hover:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
            >
                <ExitIcon />
            </button>
        </div>
    );
}
