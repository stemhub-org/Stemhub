import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PullRequest } from "@/types/pullRequest";
import { PullRequestList } from "./PullRequestList";

const main = { id: "b-main", name: "main", is_deleted: false };
const feature = { id: "b-feat", name: "drop-plus-fort", is_deleted: false };

function pullRequest(overrides: Record<string, unknown> = {}) {
    return {
        id: "pr1",
        project_id: "p1",
        source_branch_id: feature.id,
        target_branch_id: main.id,
        title: "Louder drop",
        description: null,
        status: "OPEN",
        source_head_version_id: null,
        target_head_version_id: null,
        created_by: "u1",
        created_at: new Date().toISOString(),
        closed_by: null,
        closed_at: null,
        is_deleted: false,
        deleted_at: null,
        author: { id: "u1", username: "jb" },
        source_branch: feature,
        target_branch: main,
        ...overrides,
    };
}

function renderList(pullRequests: ReturnType<typeof pullRequest>[]) {
    render(<PullRequestList projectId="p1" pullRequests={pullRequests as PullRequest[]} />);
}

describe("PullRequestList (proposals on screen)", () => {
    it("lists each proposal with its branches, author and status, linking to its page", () => {
        renderList([pullRequest()]);

        const link = screen.getByRole("link", { name: /Louder drop/ });
        expect(link.getAttribute("href")).toBe("/projects/pull-requests?id=p1&pr=pr1");
        expect(link.textContent).toContain("drop-plus-fort");
        expect(link.textContent).toContain("· jb ·");
        expect(screen.getByText("En attente d’avis")).toBeTruthy();
    });

    it("says Someone without an author and marks deleted branches", () => {
        renderList([pullRequest({ author: null, source_branch: { ...feature, is_deleted: true } })]);

        expect(screen.getByText("drop-plus-fort (supprimée)")).toBeTruthy();
        expect(screen.getByText(/· Quelqu’un ·/)).toBeTruthy();
    });

    it("puts the newest first and names each status in words", () => {
        renderList([
            pullRequest({ id: "old", title: "Old", status: "CLOSED", created_at: "2026-11-01T00:00:00Z" }),
            pullRequest({ id: "new", title: "New", status: "MERGED", created_at: "2026-11-20T00:00:00Z" }),
        ]);

        expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
            "/projects/pull-requests?id=p1&pr=new",
            "/projects/pull-requests?id=p1&pr=old",
        ]);
        expect(screen.getByText("Acceptée")).toBeTruthy();
        expect(screen.getByText("Refusée")).toBeTruthy();
    });
});
