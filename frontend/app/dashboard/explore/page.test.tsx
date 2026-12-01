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
        const producers = await screen.findByRole("region", { name: "Trending producers" });
        expect(within(producers).getAllByRole("listitem")).toHaveLength(1);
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
