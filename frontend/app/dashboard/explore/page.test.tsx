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
    level: "Ouvert à tous",
    prize: "Studio time",
    ends_at: "2026-12-01T00:00:00Z",
    created_at: "2026-11-01T00:00:00Z",
};
const event = {
    id: "e1",
    type: "Atelier",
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

        expect(await screen.findByText(/Les nouveaux projets publics des producteurs que tu suis arrivent ici/)).toBeTruthy();
    });

    it("moves between tabs with the arrow keys", () => {
        stubApi();
        renderPage();

        fireEvent.keyDown(screen.getByRole("tab", { name: "Fil d’activité" }), { key: "ArrowRight" });

        expect(screen.getByRole("tab", { name: "Découvrir" }).getAttribute("aria-selected")).toBe("true");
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
        openTab("Découvrir");

        expect((await screen.findByRole("link", { name: /Night Bus/ })).getAttribute("href")).toBe("/projects?id=p1");
        const producers = await screen.findByRole("region", { name: "Top producteurs" });
        expect(within(producers).getAllByRole("listitem")).toHaveLength(1);
    });

    it("ranks producers by trending first, with this week's activity", async () => {
        stubCreators();
        renderPage();
        openTab("Découvrir");

        const top = await screen.findByRole("region", { name: "Top producteurs" });
        expect(await within(top).findByText("rising")).toBeTruthy();
        expect(within(top).getByText("12 vues · +2 abonnés")).toBeTruthy();
        expect((within(top).getByRole("radio", { name: "Tendances" }) as HTMLInputElement).checked).toBe(true);
    });

    it("switches to the most viewed producers, loading them once", async () => {
        stubCreators();
        renderPage();
        openTab("Découvrir");
        const top = await screen.findByRole("region", { name: "Top producteurs" });
        await within(top).findByText("rising");

        fireEvent.click(within(top).getByRole("radio", { name: "Les plus vus" }));
        expect(await within(top).findByText("veteran")).toBeTruthy();
        expect(within(top).getByText("250 vues en 30 jours")).toBeTruthy();
        expect(within(top).getByText("Les plus vus des 30 derniers jours")).toBeTruthy();

        fireEvent.click(within(top).getByRole("radio", { name: "Tendances" }));
        fireEvent.click(within(top).getByRole("radio", { name: "Les plus vus" }));
        const calls = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("sort=most_viewed"));
        expect(calls).toHaveLength(1);
    });

    it("never makes up producers when there are none", async () => {
        stubApi({ "/explore/producers": () => json([]) });
        renderPage();
        openTab("Découvrir");

        const top = await screen.findByRole("region", { name: "Top producteurs" });
        expect(await within(top).findByText("Aucun producteur n’a encore de projet public.")).toBeTruthy();
        expect(within(top).queryByText("Exemple")).toBeNull();
        expect(within(top).queryByRole("listitem")).toBeNull();
    });

    it("shows an error it can retry when a section fails", async () => {
        stubApi({ "/explore/projects": () => json({ detail: "Server down" }, 503) });
        renderPage();
        openTab("Découvrir");

        expect((await screen.findByRole("alert")).textContent).toContain("Server down");
        expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
    });

    it("confirms joining a challenge in a toast", async () => {
        stubApi();
        renderPage();
        openTab("Communauté");

        fireEvent.click(await screen.findByRole("button", { name: "Participer" }));

        expect(await screen.findByText(/^Tu participes à «\sFlip this sample\s»\.$/)).toBeTruthy();
    });

    it("shows why joining a challenge failed", async () => {
        stubApi({}, () => json({ detail: "Already joined this challenge" }, 400));
        renderPage();
        openTab("Communauté");

        fireEvent.click(await screen.findByRole("button", { name: "Participer" }));

        expect(await screen.findByText("Tu participes déjà à ce défi.")).toBeTruthy();
    });

    it("confirms registering for an event in a toast", async () => {
        stubApi();
        renderPage();
        openTab("Communauté");

        fireEvent.click(await screen.findByRole("button", { name: "S’inscrire" }));

        expect(await screen.findByText(/^C’est noté pour «\sMixing live\s»\.$/)).toBeTruthy();
    });

    it("fills empty blocks with examples that are marked as such and lead nowhere", async () => {
        stubApi({ "/explore/projects": () => json([]), "/explore/producers": () => json([]) });
        renderPage();
        openTab("Découvrir");

        const hot = await screen.findByRole("region", { name: "En vue cette semaine" });
        expect(await within(hot).findByText("Exemple")).toBeTruthy();
        expect(within(hot).getByText("Pass the aux")).toBeTruthy();
        expect(within(hot).queryByRole("link")).toBeNull();
    });

    it("never posts for an example challenge", async () => {
        stubApi({ "/community": () => json([]) });
        renderPage();
        openTab("Communauté");

        fireEvent.click(await screen.findByRole("button", { name: "Participer" }));

        expect(await screen.findByText("Ceci est un exemple. Les vrais arriveront ici.")).toBeTruthy();
        const calls = vi.mocked(fetch).mock.calls as unknown as [string, RequestInit | undefined][];
        expect(calls.some(([, init]) => init?.method === "POST")).toBe(false);
    });
});
