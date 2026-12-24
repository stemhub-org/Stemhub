import { plural } from "@/lib/format";
import type { CreatorSort, Producer } from "@/types/explore";

// How GET /explore/producers ranks creators: see docs/explore-creator-ranking.md.
export const CREATOR_SORTS: readonly { value: CreatorSort; label: string; subtitle: string }[] = [
    { value: "trending", label: "Tendances", subtitle: "Les plus actifs des 7 derniers jours" },
    { value: "most_viewed", label: "Les plus vus", subtitle: "Les plus vus des 30 derniers jours" },
];

export function creatorRankReason(creator: Producer, sort: CreatorSort): string {
    if (sort === "most_viewed") return `${plural(creator.views_30d, "vue")} en 30 jours`;
    const reasons = [
        creator.views_7d > 0 && plural(creator.views_7d, "vue"),
        creator.new_followers_7d > 0 && `+${plural(creator.new_followers_7d, "abonné")}`,
        creator.versions_7d > 0 && plural(creator.versions_7d, "version"),
    ].filter(Boolean);
    // two at most, to fit on a card
    return reasons.length > 0 ? reasons.slice(0, 2).join(" · ") : plural(creator.follower_count, "abonné");
}
