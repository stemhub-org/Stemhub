import { describe, expect, it } from "vitest";
import type { Producer } from "@/types/explore";
import { creatorRankReason } from "./creatorRanking";

function creator(signals: Partial<Producer> = {}): Producer {
    return {
        id: "u1",
        username: "lea",
        avatar_url: null,
        bio: null,
        follower_count: 0,
        genres: [],
        public_project_count: 1,
        views_30d: 0,
        views_7d: 0,
        new_followers_7d: 0,
        versions_7d: 0,
        trending_score: 0,
        ...signals,
    };
}

describe("creatorRankReason", () => {
    it("explains a trending rank with this week's activity", () => {
        expect(creatorRankReason(creator({ views_7d: 12, new_followers_7d: 2, versions_7d: 1 }), "trending"))
            .toBe("12 views · +2 followers · 1 version this week");
    });

    it("leaves out what did not happen this week", () => {
        expect(creatorRankReason(creator({ new_followers_7d: 1 }), "trending")).toBe("+1 follower this week");
    });

    it("falls back to followers for a creator with no activity this week", () => {
        expect(creatorRankReason(creator({ follower_count: 7, views_30d: 40 }), "trending")).toBe("7 followers");
    });

    it("explains a most viewed rank with the views of the last 30 days", () => {
        expect(creatorRankReason(creator({ views_30d: 1, views_7d: 1 }), "most_viewed")).toBe("1 view in 30 days");
    });
});
