import type { CreatorSort, Producer } from "@/types/explore";

// How GET /explore/producers ranks creators: see docs/explore-creator-ranking.md.
export const CREATOR_SORTS: readonly { value: CreatorSort; label: string; subtitle: string }[] = [
    { value: "trending", label: "Trending", subtitle: "Most active in the last 7 days" },
    { value: "most_viewed", label: "Most viewed", subtitle: "Most viewed in the last 30 days" },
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
