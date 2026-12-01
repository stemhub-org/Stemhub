"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminStats, AdminUser, RecentUser } from "@/types/admin";
import type { UserProfile } from "@/types/user";
import { ApiError, apiFetch } from "./api";

export const ADMIN_PAGE_SIZE = 10;

const adminKeys = {
    all: ["admin"] as const,
    stats: ["admin", "stats"] as const,
    recentUsers: ["admin", "recent-users"] as const,
    users: (page: number) => ["admin", "users", page] as const,
};

/** Platform-wide figures and the sign-ups of the last 30 days. */
export function useAdminStats() {
    return useQuery<AdminStats, ApiError>({
        queryKey: adminKeys.stats,
        queryFn: () => apiFetch<AdminStats>("/api/admin/stats"),
    });
}

/** The five newest accounts. */
export function useRecentUsers() {
    return useQuery<RecentUser[], ApiError>({
        queryKey: adminKeys.recentUsers,
        queryFn: () => apiFetch<RecentUser[]>("/api/admin/recent-users"),
    });
}

/** One page of accounts, newest first. The previous page stays on screen while the next one loads. */
export function useAdminUsers(page: number) {
    return useQuery<AdminUser[], ApiError>({
        queryKey: adminKeys.users(page),
        queryFn: () => apiFetch<AdminUser[]>(`/api/admin/users?limit=${ADMIN_PAGE_SIZE}&offset=${page * ADMIN_PAGE_SIZE}`),
        placeholderData: keepPreviousData,
    });
}

function useAdminToggle(action: "toggle-admin" | "toggle-active") {
    const queryClient = useQueryClient();
    return useMutation<UserProfile, ApiError, string>({
        mutationFn: (userId) => apiFetch<UserProfile>(`/api/admin/users/${userId}/${action}`, { method: "PATCH" }),
        // the figures, the list and the recent sign-ups all show roles and statuses
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: adminKeys.all }),
    });
}

/** Gives or takes back the admin role. The API refuses it on your own account. */
export function useToggleAdmin() {
    return useAdminToggle("toggle-admin");
}

/** Deactivates or reactivates an account. The API refuses it on your own account. */
export function useToggleActive() {
    return useAdminToggle("toggle-active");
}
