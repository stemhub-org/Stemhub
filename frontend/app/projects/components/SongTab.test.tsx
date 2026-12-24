import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import type { ProjectRole } from "@/lib/pullRequestPermissions";
import type { Branch, MixerDiffChange, ProjectSummaryResponse, VersionDiffHistoryEntry } from "@/types/project";
import { SongTab } from "./SongTab";

const branch = (id: string, name: string): Branch => ({ id, name, project_id: "p1", created_at: "2026-11-01T00:00:00Z", is_deleted: false, deleted_at: null });

const summary: ProjectSummaryResponse = {
    project: { id: "p1", name: "Night Drive", description: null, category: "House", is_public: false, created_at: "2026-11-01T00:00:00Z", owner: { id: "u1", username: "jb" } },
    branches: [branch("b-main", "main"), branch("b-drop", "louder-drop")],
    recent_versions: [],
    latest_version_id: "v2",
    has_preview: false,
};

const volume: MixerDiffChange = { type: "insert_volume_changed", insert_index: 1, insert_name: "Kick", slot_index: null, before: 0.78, after: 0.84, message: "" };

function entry(id: string, message: string, previous: string | null, changes: MixerDiffChange[] = []): VersionDiffHistoryEntry {
    return {
        version: { id, message, created_at: "2026-11-08T10:00:00Z", branch_name: "main", author: { id: "u1", username: "jb" }, source_daw: "FL Studio", source_project_filename: null },
        compared_to_version_id: previous,
        status: previous ? "compared" : "initial",
        status_message: null,
        summary: null,
        changes,
    };
}

function renderSong({ history = [], role = "owner", fail = false }: { history?: VersionDiffHistoryEntry[]; role?: ProjectRole; fail?: boolean } = {}) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
        if (init?.method === "POST") return reply({ id: "b-new" }, 201);
        if (init?.method === "DELETE") return new Response(null, { status: 204 });
        if (url.includes("/branches/b-main/")) return fail ? reply({ detail: "Parser crashed" }, 500) : reply(history);
        return reply([]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const onBranchChange = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<SongTab summary={summary} branchId="b-main" role={role} onBranchChange={onBranchChange} />, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                <ToastProvider>{children}</ToastProvider>
            </QueryClientProvider>
        ),
    });
    return { fetchMock, onBranchChange };
}

describe("SongTab", () => {
    it("shows what the newest version changed, then the versions", async () => {
        renderSong({ history: [entry("v2", "Louder kick", "v1", [volume]), entry("v1", "First beat", null)] });

        const changes = await screen.findByRole("region", { name: "Ce qui a changé depuis V1" });
        expect(within(changes).getByRole("listitem").textContent).toBe("KickVolume78\u00a0%84\u00a0%");
        const newest = screen.getByRole("link", { name: /V2.*Louder kick/ });
        expect(newest.getAttribute("href")).toBe("/projects/history?id=p1&branch_id=b-main&version_id=v2");
        expect(screen.getByRole("link", { name: /V1.*First beat/ })).toBeTruthy();
    });

    it("links to the changes it leaves out", async () => {
        renderSong({ history: [entry("v2", "Mixdown", "v1", Array(9).fill(volume)), entry("v1", "First beat", null)] });

        expect((await screen.findByRole("link", { name: "Voir 1 autre changement" })).getAttribute("href")).toMatch(/version_id=v2$/);
    });

    it("compares nothing on a first version", async () => {
        renderSong({ history: [entry("v1", "First beat", null)] });

        await screen.findByRole("link", { name: /First beat/ });
        expect(screen.queryByText(/Ce qui a changé/)).toBeNull();
    });

    it("says how to save the first version", async () => {
        renderSong();
        expect(await screen.findByText(/Enregistre dans FL Studio avec l’app StemHub ouverte/)).toBeTruthy();
    });

    it("shows an error it can retry when the versions cannot be loaded", async () => {
        renderSong({ fail: true });
        expect(await screen.findByText("Impossible de charger les versions")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
    });

    it("lists the variations being tried, with a link to hear about each", async () => {
        renderSong();

        const variations = screen.getByRole("region", { name: "Variantes" });
        expect(within(variations).getByRole("heading", { name: "louder-drop" })).toBeTruthy();
        expect(within(variations).getByRole("link", { name: "Voir" }).getAttribute("href")).toBe("/projects/history?id=p1&branch_id=b-drop");
        expect(within(variations).queryByRole("heading", { name: "main" })).toBeNull();
    });

    it("lets the owner delete a variation", async () => {
        const { fetchMock } = renderSong();
        fireEvent.click(screen.getByRole("button", { name: "Choisir une variante" }));
        fireEvent.click(screen.getByRole("button", { name: "Supprimer la variante louder-drop" }));
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Supprimer" }));

        await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith("/branches/b-drop") && init?.method === "DELETE")).toBe(true));
    });

    it("offers a Viewer no way to add audio", () => {
        renderSong({ role: "Viewer" });
        expect(screen.getByText(/Personne n’a encore ajouté d’export/)).toBeTruthy();
    });
});
