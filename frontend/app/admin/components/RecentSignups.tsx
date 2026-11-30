import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import type { RecentUser } from "@/types/admin";

const DAY_MS = 24 * 60 * 60 * 1000;

export function RecentSignups({ users, now }: { users: RecentUser[]; now: number }) {
    return (
        <section aria-labelledby="recent-signups" className="border border-line">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 id="recent-signups" className="text-lg font-bold">
                    Recent sign-ups
                </h2>
                <Link
                    href="/admin/users"
                    className="flex items-center gap-1.5 caps-label text-foreground-muted transition-colors duration-150 hover:text-foreground dark:hover:text-accent"
                >
                    All users
                    <ArrowRight size={12} aria-hidden="true" />
                </Link>
            </div>
            {users.length === 0 ? (
                <p className="px-5 py-6 text-sm text-foreground-muted">No account yet.</p>
            ) : (
                <ul>
                    {users.map((user) => (
                        <li key={user.id} className="flex items-center gap-4 border-b border-line px-5 py-3.5 last:border-b-0">
                            <Avatar src={user.avatar_url} alt={user.username} name={user.username} className="size-10 shrink-0 object-cover" />
                            <div className="min-w-0 flex-1">
                                <p title={user.username} className="truncate font-bold">
                                    {user.username || <span className="font-normal text-foreground-muted">Unnamed account</span>}
                                </p>
                                <p title={formatDateTime(user.created_at)} className="text-sm text-foreground-muted">
                                    {formatTimeAgo(user.created_at, new Date(now))}
                                </p>
                            </div>
                            {user.is_admin && <Badge tone="inverse">Admin</Badge>}
                            {now - new Date(user.created_at).getTime() < DAY_MS && <Badge tone="accent">New</Badge>}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
