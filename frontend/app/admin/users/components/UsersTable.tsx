"use client";

import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { StatusLed } from "@/components/ui/StatusLed";
import { useToggleActive, useToggleAdmin } from "@/lib/admin";
import { errorMessage } from "@/lib/api";
import type { AdminUser } from "@/types/admin";

const headClasses = "px-4 py-3 text-left caps-label font-bold text-foreground-muted";

export function UsersTable({ users, currentUserId }: { users: AdminUser[]; currentUserId: string }) {
    const toast = useToast();
    const toggleAdmin = useToggleAdmin();
    const toggleActive = useToggleActive();
    const [deactivating, setDeactivating] = useState<AdminUser | null>(null);

    const onToggleAdmin = (user: AdminUser) =>
        toggleAdmin.mutate(user.id, {
            onSuccess: () => toast.success(user.is_admin ? `${user.username} is no longer an admin.` : `${user.username} is now an admin.`),
            onError: (error) => toast.error(errorMessage(error, "Couldn't change this role.")),
        });

    const onToggleActive = (user: AdminUser) =>
        toggleActive.mutate(user.id, {
            onSuccess: () => {
                setDeactivating(null);
                toast.success(user.is_active ? `${user.username} can no longer sign in.` : `${user.username} can sign in again.`);
            },
            onError: (error) => toast.error(errorMessage(error, "Couldn't change this account.")),
        });

    return (
        // Stack account details and actions on narrow screens.
        <div className="accounts overflow-x-auto border border-line">
            <table className="w-full min-w-[52rem] border-collapse">
                <thead className="border-b border-line">
                    <tr>
                        <th scope="col" className={headClasses}>
                            User
                        </th>
                        <th scope="col" className={headClasses}>
                            Email
                        </th>
                        <th scope="col" className={`${headClasses} text-right`}>
                            Projects
                        </th>
                        <th scope="col" className={headClasses}>
                            Status
                        </th>
                        <th scope="col" className={`${headClasses} text-right`}>
                            Actions
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {users.map((user) => {
                        const isYou = user.id === currentUserId;
                        return (
                            <tr key={user.id} className="border-b border-line last:border-b-0">
                                <td className="max-w-64 px-4 py-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <Avatar
                                            src={user.avatar_url}
                                            alt={user.username}
                                            name={user.username}
                                            className="size-8 shrink-0 object-cover"
                                        />
                                        <span title={user.username} className="truncate font-bold">
                                            {user.username || <span className="font-normal text-foreground-muted">Unnamed account</span>}
                                        </span>
                                        {user.is_admin && <Badge tone="inverse">Admin</Badge>}
                                    </div>
                                </td>
                                <td className="max-w-64 truncate px-4 py-3 text-sm text-foreground-muted" title={user.email}>
                                    {user.email}
                                </td>
                                <td className="px-4 py-3 text-right text-sm tabular-nums">
                                    {user.project_count}
                                    <span className="sm:hidden"> projects</span>
                                </td>
                                <td className="px-4 py-3">
                                    <StatusLed status={user.is_active ? "active" : "failed"} label={user.is_active ? "Active" : "Deactivated"} />
                                </td>
                                <td className="px-4 py-3">
                                    {isYou ? (
                                        <p className="text-right caps-label text-foreground-muted">You</p>
                                    ) : (
                                        <div className="flex justify-end gap-1">
                                            <Button variant="ghost" size="sm" onClick={() => onToggleAdmin(user)}>
                                                {user.is_admin ? "Remove admin" : "Make admin"}
                                            </Button>
                                            {user.is_active ? (
                                                <Button variant="remove" size="sm" onClick={() => setDeactivating(user)}>
                                                    Deactivate
                                                </Button>
                                            ) : (
                                                <Button variant="ghost" size="sm" onClick={() => onToggleActive(user)}>
                                                    Reactivate
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            <Dialog
                open={deactivating !== null}
                onClose={() => setDeactivating(null)}
                title="Deactivate account"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setDeactivating(null)}>
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            className="border border-signal"
                            loading={toggleActive.isPending}
                            onClick={() => deactivating && onToggleActive(deactivating)}
                        >
                            Deactivate
                        </Button>
                    </>
                }
            >
                <p className="text-sm text-foreground-muted">
                    <span className="font-bold text-foreground">{deactivating?.username}</span> won&apos;t be able to sign in. Their projects
                    stay as they are, and you can reactivate the account at any time.
                </p>
            </Dialog>
        </div>
    );
}
