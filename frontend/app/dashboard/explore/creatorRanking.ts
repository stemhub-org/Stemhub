export interface Producer {
    id: string;
    username: string;
    avatar_url: string | null;
    bio: string | null;
    follower_count: number;
    genres: string[];
    public_project_count: number;
    views_30d: number;
    views_7d: number;
    new_followers_7d: number;
    versions_7d: number;
    trending_score: number;
}

// How GET /explore/producers ranks creators: see docs/explore-creator-ranking.md.
export type CreatorSort = "trending" | "most_viewed";

export const CREATOR_SORTS: { id: CreatorSort; label: string; subtitle: string }[] = [
    { id: "trending", label: "Trending", subtitle: "Most active in the last 7 days" },
    { id: "most_viewed", label: "Most viewed", subtitle: "Most viewed in the last 30 days" },
];

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function creatorRankReason(creator: Producer, sort: CreatorSort): string {
    if (sort === "most_viewed") return `${plural(creator.views_30d, "view")} in 30 days`;
    const reasons = [
        creator.views_7d > 0 && plural(creator.views_7d, "view"),
        creator.new_followers_7d > 0 && `+${plural(creator.new_followers_7d, "follower")}`,
        creator.versions_7d > 0 && plural(creator.versions_7d, "version"),
    ].filter(Boolean);
    return reasons.length > 0 ? `${reasons.join(" · ")} this week` : plural(creator.follower_count, "follower");
}
