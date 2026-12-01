import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
const project = (id: string, name: string) => ({
    id,
    name,
    description: null,
    category: "Jazz",
    tags: null,
    like_count: 0,
    created_at: "2026-11-01T00:00:00Z",
    owner: { id: "u1", username: "mika.wav" },
});

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubApi(responses: Record<string, () => Response> = {}, post: (url: string) => Response = () => json({ ok: true })) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
            if (init?.method === "POST") return post(url);
            const match = Object.keys(responses).find((part) => url.includes(part));
            if (match) return responses[match]();
            if (url.includes("/community/challenges")) return json([challenge]);
            if (url.includes("/community/events")) return json([event]);
            return json([]);
        }),
    );
}

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ExplorePage />, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                <ToastProvider>{children}</ToastProvider>
            </QueryClientProvider>
        ),
    });
}

const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

function creator(username: string, signals: Record<string, number>) {
    return {
        id: username, username, avatar_url: null, bio: null, genres: [], follower_count: 0, public_project_count: 1,
        views_30d: 0, views_7d: 0, new_followers_7d: 0, versions_7d: 0, trending_score: 0, ...signals,
    };
}

function stubCreators() {
    stubApi({
        "/explore/producers?sort=trending": () => json([creator("rising", { views_7d: 12, new_followers_7d: 2, trending_score: 22 })]),
        "/explore/producers?sort=most_viewed": () => json([creator("veteran", { views_30d: 250 })]),
    });
}

describe("ExplorePage", () => {
    it("says why the activity feed is empty", async () => {
        stubApi();
        renderPage();

        expect(await screen.findByText(/This feed shows the new public projects of the producers you follow/)).toBeTruthy();
    });

    it("moves between tabs with the arrow keys", () => {
        stubApi();
        renderPage();

        fireEvent.keyDown(screen.getByRole("tab", { name: "Activity feed" }), { key: "ArrowRight" });

        expect(screen.getByRole("tab", { name: "Discover" }).getAttribute("aria-selected")).toBe("true");
    });

    it("opens a public project from its card and hides producers without a name", async () => {
        stubApi({
            "/explore/projects": () => json([project("p1", "Night Bus")]),
            "/explore/producers": () => json([
                { id: "u1", username: "mika.wav", avatar_url: null, bio: null, follower_count: 0, genres: ["House"] },
                { id: "u2", username: " ", avatar_url: null, bio: null, follower_count: 0, genres: null },
            ]),
        });
        renderPage();
        openTab("Discover");

        expect((await screen.findByRole("link", { name: /Night Bus/ })).getAttribute("href")).toBe("/projects?id=p1");
        const producers = await screen.findByRole("region", { name: "Top producers" });
        expect(within(producers).getAllByRole("listitem")).toHaveLength(1);
    });

    it("ranks producers by trending first, with this week's activity", async () => {
        stubCreators();
        renderPage();
        openTab("Discover");

        const top = await screen.findByRole("region", { name: "Top producers" });
        expect(await within(top).findByText("rising")).toBeTruthy();
        expect(within(top).getByText("12 views · +2 followers this week")).toBeTruthy();
        expect((within(top).getByRole("radio", { name: "Trending" }) as HTMLInputElement).checked).toBe(true);
    });

    it("switches to the most viewed producers, loading them once", async () => {
        stubCreators();
        renderPage();
        openTab("Discover");
        const top = await screen.findByRole("region", { name: "Top producers" });
        await within(top).findByText("rising");

        fireEvent.click(within(top).getByRole("radio", { name: "Most viewed" }));
        expect(await within(top).findByText("veteran")).toBeTruthy();
        expect(within(top).getByText("250 views in 30 days")).toBeTruthy();
        expect(within(top).getByText("Most viewed in the last 30 days")).toBeTruthy();

        fireEvent.click(within(top).getByRole("radio", { name: "Trending" }));
        fireEvent.click(within(top).getByRole("radio", { name: "Most viewed" }));
        const calls = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("sort=most_viewed"));
        expect(calls).toHaveLength(1);
    });

    it("never makes up producers when there are none", async () => {
        stubApi({ "/explore/producers": () => json([]) });
        renderPage();
        openTab("Discover");

        const top = await screen.findByRole("region", { name: "Top producers" });
        expect(await within(top).findByText("No producer with a public project yet.")).toBeTruthy();
        expect(within(top).queryByText("Example")).toBeNull();
        expect(within(top).queryByRole("listitem")).toBeNull();
    });

    it("shows an error it can retry when a section fails", async () => {
        stubApi({ "/explore/projects": () => json({ detail: "Server down" }, 503) });
        renderPage();
        openTab("Discover");

        expect((await screen.findByRole("alert")).textContent).toContain("Server down");
        expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    });

    it("confirms joining a challenge in a toast", async () => {
        stubApi();
        renderPage();
        openTab("Community");

        fireEvent.click(await screen.findByRole("button", { name: "Join now" }));

        expect(await screen.findByText("You joined “Flip this sample”.")).toBeTruthy();
    });

    it("shows why joining a challenge failed", async () => {
        stubApi({}, () => json({ detail: "Already joined" }, 400));
        renderPage();
        openTab("Community");

        fireEvent.click(await screen.findByRole("button", { name: "Join now" }));

        expect(await screen.findByText("Already joined")).toBeTruthy();
    });

    it("confirms registering for an event in a toast", async () => {
        stubApi();
        renderPage();
        openTab("Community");

        fireEvent.click(await screen.findByRole("button", { name: "Register" }));

        expect(await screen.findByText("You're registered for “Mixing live”.")).toBeTruthy();
    });

    it("fills empty blocks with examples that are marked as such and lead nowhere", async () => {
        stubApi({ "/explore/projects": () => json([]), "/explore/producers": () => json([]) });
        renderPage();
        openTab("Discover");

        const hot = await screen.findByRole("region", { name: "Hot this week" });
        expect(await within(hot).findByText("Example")).toBeTruthy();
        expect(within(hot).getByText("Pass the aux")).toBeTruthy();
        expect(within(hot).queryByRole("link")).toBeNull();
    });

    it("never posts for an example challenge", async () => {
        stubApi({ "/community": () => json([]) });
        renderPage();
        openTab("Community");

        fireEvent.click(await screen.findByRole("button", { name: "Join now" }));

        expect(await screen.findByText("This is an example. Real ones will show up here.")).toBeTruthy();
        const calls = vi.mocked(fetch).mock.calls as unknown as [string, RequestInit | undefined][];
        expect(calls.some(([, init]) => init?.method === "POST")).toBe(false);
    });
});
