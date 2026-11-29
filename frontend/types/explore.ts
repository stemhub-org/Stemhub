import type { OwnerSummary } from "./project";

// ── Explore (routers/explore.py) and community (routers/community.py) ──

export interface ExploreProject {
    id: string;
    name: string;
    description: string | null;
    category: string | null;
    tags: string[] | null;
    like_count: number;
    created_at: string;
    owner: OwnerSummary;
}

/** A new public project by someone the user follows. */
export interface ExploreFeedItem {
    id: string;
    action_type: string;
    project_id: string;
    project_name: string;
    producer: OwnerSummary;
    created_at: string;
}

export interface Producer {
    id: string;
    username: string;
    avatar_url: string | null;
    bio: string | null;
    follower_count: number;
    genres: string[] | null;
}

export interface PlatformUpdate {
    id: string;
    version_string: string;
    title: string;
    description: string;
    created_at: string;
}

export interface Challenge {
    id: string;
    title: string;
    description: string;
    level: string;
    prize: string;
    ends_at: string;
    created_at: string;
}

export interface CommunityEvent {
    id: string;
    type: string;
    title: string;
    host_name: string;
    event_date: string;
    created_at: string;
}
