import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DashboardProjectsPage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

const projects = [
    { id: "p1", owner_id: "u1", name: "Night Drive", is_public: true, created_at: "2026-11-01T00:00:00Z", is_deleted: false },
    { id: "p2", owner_id: "u1", name: "Basement Tapes", is_public: false, created_at: "2026-11-20T00:00:00Z", is_deleted: false },
    { id: "p3", owner_id: "u2", name: "Aurora Loop", is_public: false, created_at: "2026-10-01T00:00:00Z", is_deleted: false },
];

function renderPage() {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            if (url.endsWith("/auth/me")) return json({ id: "u1", username: "jb" });
            if (url.endsWith("/projects/")) return json(projects);
            return json({ daily_activity: [], total_versions: url.includes("p1") ? 12 : 0, total_contributors: 1 });
        }),
    );
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
    );
    return render(<DashboardProjectsPage />, { wrapper: Wrapper });
}

const names = () => screen.getAllByRole("listitem").map((item) => within(item).getAllByText(/./)[0].textContent);

describe("DashboardProjectsPage", () => {
    it("lists the newest projects first, with their real version count", async () => {
        renderPage();

        expect(await screen.findByText("12 versions")).toBeTruthy();
        expect(names()).toEqual(["Basement Tapes", "Night Drive", "Aurora Loop"]);
    });

    it("counts and filters the projects shared with you", async () => {
        renderPage();
        await screen.findByText("Night Drive");

        fireEvent.click(screen.getByRole("radio", { name: "Partagés avec toi 1" }));

        expect(names()).toEqual(["Aurora Loop"]);
    });

    it("sorts by name", async () => {
        renderPage();
        await screen.findByText("Night Drive");

        fireEvent.click(screen.getByRole("radio", { name: "Nom" }));

        expect(names()).toEqual(["Aurora Loop", "Basement Tapes", "Night Drive"]);
    });

    it("says when the search finds nothing", async () => {
        renderPage();
        await screen.findByText("Night Drive");

        fireEvent.change(screen.getByPlaceholderText("Trouver un projet"), { target: { value: "zzz" } });

        expect(screen.getByRole("status").textContent).toContain("Aucun résultat pour «\u00a0zzz\u00a0»");
    });

    it("shows nothing fake: no followers, stars or favorite button", async () => {
        renderPage();
        await screen.findByText("Night Drive");

        expect(screen.queryByText(/followers/)).toBeNull();
        expect(screen.queryByText(/stars/)).toBeNull();
        expect(screen.queryByRole("button", { name: /Favorite/ })).toBeNull();
    });
});
