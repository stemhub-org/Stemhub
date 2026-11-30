import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import ExplorePage from "./page";

const challenge = {
    id: "c1",
    title: "Flip this sample",
    description: "One sample, one week.",
    level: "Open",
    prize: "Studio time",
    ends_at: "2026-12-01T00:00:00Z",
    created_at: "2026-11-01T00:00:00Z",
};
const event = {
    id: "e1",
    type: "Workshop",
    title: "Mixing live",
    host_name: "jb",
    event_date: "2026-12-05T18:00:00Z",
    created_at: "2026-11-01T00:00:00Z",
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubApi(post: (url: string) => Response) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
            if (init?.method === "POST") return post(url);
            if (url.includes("/community/challenges")) return json([challenge]);
            if (url.includes("/community/events")) return json([event]);
            return json([]);
        }),
    );
}

async function openCommunityTab() {
    render(<ExplorePage />, { wrapper: ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider> });
    fireEvent.click(await screen.findByRole("button", { name: /Community/ }));
}

function creator(username: string, signals: Record<string, number>) {
    return {
        id: username, username, avatar_url: null, bio: null, genres: [], follower_count: 0, public_project_count: 1,
        views_30d: 0, views_7d: 0, new_followers_7d: 0, versions_7d: 0, trending_score: 0, ...signals,
    };
}

describe("ExplorePage top creators", () => {
    function stubCreators() {
        const fetchMock = vi.fn(async (url: string) => {
            if (url.includes("/explore/producers?sort=trending")) {
                return json([creator("rising", { views_7d: 12, new_followers_7d: 2, trending_score: 22 })]);
            }
            if (url.includes("/explore/producers?sort=most_viewed")) {
                return json([creator("veteran", { views_30d: 250 })]);
            }
            return json([]);
        });
        vi.stubGlobal("fetch", fetchMock);
        return fetchMock;
    }

    async function openDiscoverTab() {
        render(<ExplorePage />, { wrapper: ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider> });
        fireEvent.click(await screen.findByRole("button", { name: /Discover/ }));
    }

    it("shows trending creators with this week's activity", async () => {
        stubCreators();
        await openDiscoverTab();

        expect(await screen.findByText("rising")).toBeTruthy();
        expect(screen.getByText("12 views · +2 followers this week")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Trending" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("switches to the most viewed creators, loading them once", async () => {
        const fetchMock = stubCreators();
        await openDiscoverTab();
        await screen.findByText("rising");

        fireEvent.click(screen.getByRole("button", { name: "Most viewed" }));
        expect(await screen.findByText("veteran")).toBeTruthy();
        expect(screen.getByText("250 views in 30 days")).toBeTruthy();
        expect(screen.getByText("Most viewed in the last 30 days")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Trending" }));
        fireEvent.click(screen.getByRole("button", { name: "Most viewed" }));
        const mostViewedCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("sort=most_viewed"));
        expect(mostViewedCalls).toHaveLength(1);
    });
});

describe("ExplorePage community", () => {
    it("confirms joining a challenge in a toast", async () => {
        stubApi(() => json({ ok: true }));
        await openCommunityTab();

        fireEvent.click(await screen.findByRole("button", { name: "Join Now" }));

        expect(await screen.findByText("You joined “Flip this sample”.")).toBeTruthy();
    });

    it("shows why joining a challenge failed", async () => {
        stubApi(() => json({ detail: "Already joined" }, 400));
        await openCommunityTab();

        fireEvent.click(await screen.findByRole("button", { name: "Join Now" }));

        expect(await screen.findByText("Already joined")).toBeTruthy();
    });

    it("confirms registering for an event in a toast", async () => {
        stubApi(() => json({ ok: true }));
        await openCommunityTab();

        fireEvent.click(await screen.findByRole("button", { name: "Register for Event" }));

        expect(await screen.findByText("You're registered for “Mixing live”.")).toBeTruthy();
    });
});
