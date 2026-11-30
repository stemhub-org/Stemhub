import type { UserProfile } from "./user";

// ── GET /api/admin/stats (backend `AdminStats`) ──
export interface DailySignup {
    /** YYYY-MM-DD */
    date: string;
    count: number;
}

export interface AdminStats {
    total_users: number;
    total_projects: number;
    active_users: number;
    admin_users: number;
    public_projects: number;
    private_projects: number;
    /** Oldest day first, days without a sign-up included. */
    signups_last_30_days: DailySignup[];
}

// ── GET /api/admin/recent-users (backend `RecentUser`) ──
export interface RecentUser {
    id: string;
    username: string;
    email: string;
    avatar_url: string | null;
    created_at: string;
    is_admin: boolean;
}

// ── GET /api/admin/users (backend `UserWithProjects`) ──
export interface AdminUser extends UserProfile {
    project_count: number;
}
