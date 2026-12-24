import { describe, expect, it, vi } from "vitest";
import { API_URL } from "./api";
import { ACTIVITY_PAGE_SIZE, fetchProjectActivityPage, fetchProjectActivitySince } from "./activityFeed";

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function item(id: string, occurredAt = "2026-11-08T10:00:00Z") {
    return {
        id: `version_saved:${id}`,
        type: "version_saved",
        occurred_at: occurredAt,
        actor: null,
        branch: null,
        version: null,
        pull_request: null,
    };
}

describe("fetchProjectActivityPage", () => {
    it("asks for one page with the page size", async () => {
        const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => json({ items: [], next_cursor: null }));
        vi.stubGlobal("fetch", fetchMock);

        await fetchProjectActivityPage("p1", {});

        expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/projects/p1/activity?limit=${ACTIVITY_PAGE_SIZE}`);
    });

    it("passes the cursor and repeats types", async () => {
        const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => json({ items: [], next_cursor: null }));
        vi.stubGlobal("fetch", fetchMock);

        await fetchProjectActivityPage("p1", { cursor: "abc_-", types: ["branch_created", "branch_deleted"] });

        const url = new URL(fetchMock.mock.calls[0][0]);
        expect(url.searchParams.get("cursor")).toBe("abc_-");
        expect(url.searchParams.getAll("types")).toEqual(["branch_created", "branch_deleted"]);
    });
});

describe("fetchProjectActivitySince", () => {
    it("reads pages until it goes past the date, and keeps only what's after it", async () => {
        const fetchMock = vi.fn(async (url: string) =>
            new URL(url).searchParams.get("cursor") === "page-2"
                ? json({ items: [item("b", "2026-12-08T10:00:00Z"), item("c", "2026-12-01T10:00:00Z")], next_cursor: "page-3" })
                : json({ items: [item("a", "2026-12-09T10:00:00Z")], next_cursor: "page-2" }),
        );
        vi.stubGlobal("fetch", fetchMock);

        const items = await fetchProjectActivitySince("p1", new Date("2026-12-07T00:00:00Z"));

        expect(items.map((entry) => entry.id)).toEqual(["version_saved:a", "version_saved:b"]);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
});
