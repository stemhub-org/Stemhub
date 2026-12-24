import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/components/ToastProvider";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HistoryPage from "./page";

let search = "";
vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(search),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    usePathname: () => "/projects/history",
}));

const branches = [
    { id: "b-feat", name: "feature", created_at: "2026-11-06T09:00:00Z" },
    { id: "b-main", name: "main", created_at: "2026-11-01T09:00:00Z" },
];
const summary = {
    project: { id: "p1", name: "Night Drive", owner: { id: "u1", username: "jb" } },
    branches,
    recent_versions: [],
    latest_version_id: null,
    has_preview: false,
};

function entry(id: string, message: string, createdAt: string, branchName = "main", changes = 0) {
    return {
        version: {
            id,
            message,
            created_at: createdAt,
            branch_name: branchName,
            author: { id: "u1", username: "jb" },
            source_daw: "FL Studio",
            source_project_filename: "beat.flp",
        },
        compared_to_version_id: null,
        status: changes ? "compared" : "initial",
        status_message: null,
        summary: changes ? { total_changes: changes, inserts_changed: 1, slots_changed: 0, parameter_changes: changes } : null,
        changes: Array.from({ length: changes }, (_, index) => ({
            type: "insert_volume_changed",
            insert_index: 3,
            insert_name: "Kick",
            slot_index: null,
            before: 0.8,
            after: 0.7,
            message: `Volume change ${index + 1}`,
        })),
    };
}

const histories: Record<string, unknown> = {
    "b-main": [entry("m2", "Louder kick", "2026-11-08T10:00:00Z", "main", 2), entry("m1", "First beat", "2026-11-02T10:00:00Z")],
    "b-feat": [entry("f1", "Faster tempo", "2026-11-07T10:00:00Z", "feature")],
};

function serve(overrides: Record<string, () => Response> = {}) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            const branch = Object.keys(histories).find((id) => url.includes(`/branches/${id}/`));
            if (branch) return overrides[branch]?.() ?? json(histories[branch]);
            if (url.includes("pull-requests") || url.includes("collaborators")) return json([]);
            return json(summary);
        }),
    );
}

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    return render(<HistoryPage />, { wrapper: Wrapper });
}

describe("HistoryPage", () => {
    beforeEach(() => {
        search = "id=p1";
    });

    it("shows main on top and selects its newest version", async () => {
        serve();

        renderPage();

        const arrangement = await screen.findByRole("group", { name: "Arrangement" });
        await within(arrangement).findByRole("button", { name: /^V1 de feature/ });
        const names = within(arrangement).getAllByText(/^(Mix original|feature)$/).map((node) => node.textContent);
        expect(names).toEqual(["Mix original", "feature"]);
        expect(within(arrangement).getByRole("button", { name: /^V2 (de|du) mix original/i }).getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByRole("heading", { name: "Louder kick" })).toBeTruthy();
        expect(screen.getByText(/^Mixeur · 2 changements/)).toBeTruthy();
    });

    it("starts on the branch given in the URL", async () => {
        search = "id=p1&branch_id=b-feat";
        serve();

        renderPage();

        expect(await screen.findByRole("heading", { name: "Faster tempo" })).toBeTruthy();
    });

    it("moves between versions with the arrow keys", async () => {
        serve();
        renderPage();
        const newest = await screen.findByRole("button", { name: /^V2 (de|du) mix original/i });

        fireEvent.keyDown(newest, { key: "ArrowLeft" });
        expect(await screen.findByRole("heading", { name: "First beat" })).toBeTruthy();

        fireEvent.keyDown(screen.getByRole("button", { name: /^V1 (de|du) mix original/i }), { key: "ArrowDown" });
        expect(await screen.findByRole("heading", { name: "Faster tempo" })).toBeTruthy();
    });

    it("keeps the other branches when one fails, with a way to load it again", async () => {
        serve({ "b-feat": () => json({ detail: "Parser crashed" }, 500) });

        renderPage();

        expect(await screen.findByRole("button", { name: "Recharger feature" })).toBeTruthy();
        expect(screen.getByRole("heading", { name: "Louder kick" })).toBeTruthy();
    });

    it("tells what to do when nothing has been saved yet", async () => {
        serve({ "b-main": () => json([]), "b-feat": () => json([]) });

        renderPage();

        expect(await screen.findByText("Pas encore de version.")).toBeTruthy();
    });

    it("gives the exact save time on hover", async () => {
        serve();

        const { container } = renderPage();

        await screen.findByRole("heading", { name: "Louder kick" });
        const time = container.querySelector("section time");
        expect(time?.getAttribute("dateTime")).toBe("2026-11-08T10:00:00Z");
        expect(time?.getAttribute("title")).toMatch(/^08\/11\/2026 à \d\d:\d\d$/);
    });
});
