import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600 * 1000).toISOString();
const nightDrive = { id: "p1", owner_id: "u1", name: "Night Drive", is_public: false, created_at: hoursAgo(48), is_deleted: false };

/** A small fake API: the user, their projects, and what moved on them. */
function fakeApi({ projects = [nightDrive], activity = [] as unknown[], pullRequests = [] as unknown[] } = {}) {
    return vi.fn(async (url: string) => {
        const path = new URL(url).pathname;
        if (path.endsWith("/auth/me")) return json({ id: "u1", username: "jb" });
        if (path.endsWith("/projects/")) return json(projects);
        if (path.endsWith("/stats/activity")) return json({ daily_activity: [{ date: "2026-12-01", count: 1 }], total_versions: 1, total_contributors: 1 });
        if (path.endsWith("/activity")) return json({ items: activity, next_cursor: null });
        if (path.endsWith("/pull-requests")) return json(pullRequests);
        if (path.endsWith("/diff")) {
            return json({ status: "compared", status_message: null, base_version_id: null, head_version_id: null, changes: [], summary: { total_changes: 5, inserts_changed: 2, slots_changed: 0, parameter_changes: 3 } });
        }
        return json({ total_bytes: 0, projects: [] });
    });
}

describe("DashboardPage", () => {
    beforeEach(() => localStorage.clear());

    it("draws what moved since the last session, and this week's recap", async () => {
        const saved = { id: "version_saved:v1", type: "version_saved", occurred_at: hoursAgo(1), actor: { id: "u2", username: "mika.wav" }, branch: { id: "b1", name: "main", is_deleted: false }, version: null, pull_request: null };
        vi.stubGlobal("fetch", fakeApi({ activity: [saved] }));

        renderPage();

        const lane = await screen.findByRole("list", { name: "Night Drive" });
        expect(lane.textContent).toContain("mika.wav saved a version");
        expect(screen.getByText(/1 version saved on 1 project/)).toBeTruthy();
        expect(screen.getByText("jb")).toBeTruthy();
    });

    it("shows the proposals waiting on your projects, with their mixer changes", async () => {
        const proposal = {
            id: "pr1", project_id: "p1", title: "Heavier drums for the drop", status: "OPEN", is_deleted: false, created_at: hoursAgo(3),
            author: { id: "u3", username: "rhodes.lab" },
            source_branch: { id: "b2", name: "drums-v2", is_deleted: false }, target_branch: { id: "b1", name: "main", is_deleted: false },
        };
        vi.stubGlobal("fetch", fakeApi({ pullRequests: [proposal] }));

        renderPage();

        expect(await screen.findByText("Heavier drums for the drop")).toBeTruthy();
        expect(screen.getByText("proposed by rhodes.lab")).toBeTruthy();
        expect(await screen.findByText("2 inserts")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/projects/pull-requests?id=p1&pr=pr1");
    });

    it("shows the error and retries instead of an empty dashboard", async () => {
        let projectsCalls = 0;
        const api = fakeApi();
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => {
                if (new URL(url).pathname.endsWith("/projects/") && ++projectsCalls === 1) return json({ detail: "Database unavailable" }, 503);
                return api(url);
            }),
        );

        renderPage();

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toContain("Database unavailable");

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        expect(await screen.findByText("Nothing waiting. Go make some noise.")).toBeTruthy();
    });

    it("shows the first steps to a new producer", async () => {
        vi.stubGlobal("fetch", fakeApi({ projects: [] }));

        renderPage();

        expect(await screen.findByRole("heading", { name: "First steps" })).toBeTruthy();
        expect(screen.getByText("Save in FL Studio")).toBeTruthy();
    });

    it("offers to continue the project you opened last", async () => {
        localStorage.setItem("stemhub.recent-projects", JSON.stringify(["p1"]));
        vi.stubGlobal("fetch", fakeApi());

        renderPage();

        const panel = await screen.findByRole("group", { name: "Continue where you left off" });
        expect(panel.querySelector("a")?.getAttribute("href")).toBe("/projects?id=p1");
    });
});
