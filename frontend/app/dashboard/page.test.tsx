import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    return render(<DashboardPage />, { wrapper: Wrapper });
}

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("DashboardPage", () => {
    it("shows the user and their projects", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) =>
                url.endsWith("/auth/me")
                    ? json({ id: "u1", username: "jb" })
                    : json([{ id: "p1", name: "Night Drive", category: "Trap", created_at: new Date().toISOString(), is_deleted: false }]),
            ),
        );

        renderPage();

        expect(await screen.findByText("Night Drive")).toBeTruthy();
        expect(screen.getByText("jb")).toBeTruthy();
    });

    it("shows the error and retries instead of an empty dashboard", async () => {
        let projectsCalls = 0;
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => {
                if (url.endsWith("/auth/me")) return json({ id: "u1", username: "jb" });
                projectsCalls += 1;
                return projectsCalls === 1
                    ? json({ detail: "Database unavailable" }, 503)
                    : json([{ id: "p1", name: "Night Drive", category: "Trap", created_at: new Date().toISOString(), is_deleted: false }]);
            }),
        );

        renderPage();

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toContain("Database unavailable");

        fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

        expect(await screen.findByText("Night Drive")).toBeTruthy();
    });

    it("counts your projects, the shared ones and the public ones from the API", async () => {
        const now = new Date().toISOString();
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => {
                if (url.endsWith("/auth/me")) return json({ id: "u1", username: "jb" });
                if (url.endsWith("/projects/")) {
                    return json([
                        { id: "p1", owner_id: "u1", name: "Night Drive", is_public: true, created_at: now, is_deleted: false },
                        { id: "p2", owner_id: "u1", name: "Soft Launch", is_public: false, created_at: now, is_deleted: false },
                        { id: "p3", owner_id: "u2", name: "Their Beat", is_public: false, created_at: now, is_deleted: false },
                    ]);
                }
                return json({ total_bytes: 0, projects: [], daily_activity: [], total_versions: 0, total_contributors: 0 });
            }),
        );

        renderPage();

        const figures = await screen.findAllByRole("definition");
        expect(figures.map((figure) => figure.textContent)).toEqual(
            expect.arrayContaining(["2", "1 public · 1 privé", "1"])
        );
        expect(screen.getByText("Partagé")).toBeTruthy();
    });

    it("tells a new producer how projects get here", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) =>
                url.endsWith("/auth/me") ? json({ id: "u1", username: "jb" }) : json(url.endsWith("/projects/") ? [] : { total_bytes: 0, projects: [] }),
            ),
        );

        renderPage();

        expect(await screen.findByText("Pas encore de projet.")).toBeTruthy();
        expect(screen.getByText(/Enregistre dans FL Studio, ou/)).toBeTruthy();
        expect(screen.getByRole("link", { name: "Obtenir l’app" }).getAttribute("href")).toBe("/download");
    });

    it("offers to continue the project you opened last", async () => {
        localStorage.setItem("stemhub.recent-projects", JSON.stringify(["p1"]));
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => {
                if (url.endsWith("/auth/me")) return json({ id: "u1", username: "jb" });
                if (url.endsWith("/projects/")) {
                    return json([{ id: "p1", owner_id: "u1", name: "Night Drive", created_at: new Date().toISOString(), is_deleted: false }]);
                }
                return json({ total_bytes: 0, projects: [], daily_activity: [], total_versions: 0, total_contributors: 0 });
            }),
        );

        renderPage();

        const panel = await screen.findByRole("group", { name: "Reprendre là où tu t’es arrêté" });
        expect(panel.querySelector("a")?.getAttribute("href")).toBe("/projects?id=p1");
        localStorage.clear();
    });
});
