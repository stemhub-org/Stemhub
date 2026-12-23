import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import type { ProjectSummaryResponse } from "@/types/project";
import { PublicProject } from "./PublicProject";

const summary: ProjectSummaryResponse = {
    project: { id: "p1", name: "Night Drive", description: "Late drive", category: "Electronic", is_public: true, created_at: "2026-11-01T00:00:00Z", owner: { id: "u1", username: "jb" } },
    branches: [],
    recent_versions: [],
    latest_version_id: null,
    has_preview: false,
};
const published = (id: string, name: string, likes = 0) => ({ id, name, description: null, category: "House", tags: null, like_count: likes, created_at: "2026-11-01T00:00:00Z", owner: { id: "u1", username: "jb" } });

function renderPublic(people = ["jb"]) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "PUT") return new Response(null, { status: 204 });
        const body = url.endsWith("/projects") ? [published("p1", "Night Drive", 3), published("p2", "Soft Launch")] : { username: "jb", is_following: false };
        return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<PublicProject summary={summary} people={people} />, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                <ToastProvider>{children}</ToastProvider>
            </QueryClientProvider>
        ),
    });
    return fetchMock;
}

describe("PublicProject", () => {
    it("shows the song, who made it and its real likes", async () => {
        renderPublic(["jb", "mika.wav", "lea"]);

        expect(screen.getByRole("heading", { name: "Night Drive" })).toBeTruthy();
        expect(screen.getByText("avec mika.wav et lea")).toBeTruthy();
        expect(await screen.findByText(/^Électronique · 3\sj’aime$/)).toBeTruthy();
    });

    it("suggests the producer's other public projects, not this one", async () => {
        renderPublic();

        const more = await screen.findByRole("region", { name: "Aussi de jb" });
        expect(within(more).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/projects?id=p2"]);
    });

    it("follows the producer", async () => {
        const fetchMock = renderPublic();
        fireEvent.click(await screen.findByRole("button", { name: "Suivre jb" }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/users\/jb\/follow$/), expect.objectContaining({ method: "PUT" })));
    });
});
