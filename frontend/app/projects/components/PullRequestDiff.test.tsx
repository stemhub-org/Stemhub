import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PullRequestDiff } from "./PullRequestDiff";

function renderDiff(body: unknown, status = 200) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<PullRequestDiff pullRequestId="pr1" targetName="main" sourceName="drop-plus-fort" />, {
        wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
}

function diff(overrides: Record<string, unknown> = {}) {
    return { status: "compared", status_message: null, base_version_id: "v1", head_version_id: "v2", summary: null, changes: [], ...overrides };
}

const volume = {
    type: "insert_volume_changed", insert_index: 1, insert_name: "Kick", slot_index: null,
    before: 9984, after: 10752, message: "",
};
const plugin = {
    type: "slot_added", insert_index: 1, insert_name: "Kick", slot_index: 1,
    before: null, after: { index: 1, plugin_name: "Fruity Reeverb 2" }, message: "",
};

describe("PullRequestDiff", () => {
    it("shows each change from the value now to the proposed one", async () => {
        renderDiff(
            diff({
                summary: { total_changes: 2, inserts_changed: 1, slots_changed: 1, parameter_changes: 1 },
                changes: [volume, plugin],
            }),
        );

        expect(await screen.findByText("2 changements · 1 insert · 1 slot d’effet")).toBeTruthy();
        const [volumeRow, slotRow] = screen.getAllByRole("listitem").map((row) => row.textContent);
        expect(volumeRow).toBe("KickVolume78\u00a0%84\u00a0%");
        expect(slotRow).toBe("KickSlot 2 · Effet ajouté—Fruity Reeverb 2");
    });

    it("shows a project-level change as a sentence", async () => {
        const message = "The FL Studio project file changed, but its mixer could not be read, so no mixer diff is available.";
        renderDiff(
            diff({
                summary: { total_changes: 1, inserts_changed: 0, slots_changed: 0, parameter_changes: 0 },
                changes: [{ type: "project_file_changed", insert_index: null, insert_name: null, slot_index: null, before: {}, after: {}, message }],
            }),
        );

        expect(await screen.findByText("Le fichier du projet a changé, en dehors du mixeur.")).toBeTruthy();
    });

    it("says so when the mixers are identical", async () => {
        renderDiff(diff({ summary: { total_changes: 0, inserts_changed: 0, slots_changed: 0, parameter_changes: 0 } }));

        expect(await screen.findByText("Le mixeur est le même des deux côtés. Les changements sont ailleurs dans le projet.")).toBeTruthy();
        expect(screen.queryByRole("list")).toBeNull();
    });

    it("says when there is nothing to compare", async () => {
        renderDiff(diff({ status: "unsupported", status_message: "Only FL Studio projects can be compared" }));
        expect(await screen.findByText("Impossible de comparer ces versions.")).toBeTruthy();
    });

    it("warns when the target branch moved since the proposal was sent", async () => {
        renderDiff(diff({ status: "target_moved" }));
        expect(await screen.findByText(/nouvelles versions sont arrivées dans «\smain\s»/)).toBeTruthy();
    });

    it("says which branch has no version", async () => {
        renderDiff(diff({ status: "no_source_version" }));
        expect(await screen.findByText(/^Pas encore de version dans «\sdrop-plus-fort\s»/)).toBeTruthy();
    });

    it("says accepting starts the history of an empty target", async () => {
        renderDiff(diff({ status: "no_target_version" }));
        expect(await screen.findByText(/^Pas encore de version dans «\smain\s»/)).toBeTruthy();
    });

    it("shows an error it can retry when the diff cannot be loaded", async () => {
        renderDiff({ detail: "Server error" }, 500);
        expect(await screen.findByText("Impossible de charger les changements")).toBeTruthy();
    });
});
