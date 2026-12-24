import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import PullRequestPage from "./page";

let search = "id=p1&pr=pr1";
vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(search),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    usePathname: () => "/projects/pull-requests",
}));

const main = { id: "b-main", name: "main", is_deleted: false };
const feature = { id: "b-feat", name: "drop-plus-fort", is_deleted: false };

function pullRequest(overrides: Record<string, unknown> = {}) {
    return {
        id: "pr1",
        project_id: "p1",
        source_branch_id: feature.id,
        target_branch_id: main.id,
        title: "Louder drop",
        description: "Kick +2 dB",
        status: "OPEN",
        source_head_version_id: null,
        target_head_version_id: null,
        created_by: "jb",
        created_at: new Date().toISOString(),
        closed_by: null,
        closed_at: null,
        is_deleted: false,
        deleted_at: null,
        author: { id: "jb", username: "jb" },
        source_branch: feature,
        target_branch: main,
        ...overrides,
    };
}

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

interface Setup {
    me?: string;
    collaborators?: unknown[];
    pr?: Record<string, unknown>;
    accept?: () => Response;
    diff?: () => Response | Promise<Response>;
}

const mixerDiff = {
    status: "compared",
    status_message: null,
    base_version_id: "v-main",
    head_version_id: "v-feat",
    summary: { total_changes: 1, inserts_changed: 1, slots_changed: 0, parameter_changes: 1 },
    changes: [
        {
            type: "insert_volume_changed", insert_index: 1, insert_name: "Kick", slot_index: null,
            before: 100, after: 120, message: 'Insert 1 "Kick" volume changed: 100 -> 120',
        },
    ],
};

const diffRequests = (fetchMock: ReturnType<typeof renderPage>) =>
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/pull-requests/pr1/diff"));

function renderPage({ me = "owner", collaborators = [], pr = pullRequest(), accept, diff }: Setup = {}) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        const path = new URL(url).pathname;
        if (path === "/auth/me") return json({ id: me, username: me });
        if (path === "/projects/p1/summary") {
            return json({
                project: { id: "p1", name: "Demo", owner: { id: "owner", username: "owner" } },
                branches: [],
                recent_versions: [],
                latest_version_id: null,
                has_preview: false,
            });
        }
        if (path === "/projects/p1/collaborators/") return json(collaborators);
        if (path === "/pull-requests/pr1/accept" && init?.method === "POST") {
            return accept ? accept() : json(pullRequest({ status: "MERGED", closed_by: me, closed_at: new Date().toISOString() }));
        }
        if (path === "/pull-requests/pr1/diff") return diff ? diff() : json(mixerDiff);
        if (path === "/pull-requests/pr1") return json(pr);
        return json({ detail: "Not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<PullRequestPage />, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                <ToastProvider>{children}</ToastProvider>
            </QueryClientProvider>
        ),
    });
    return fetchMock;
}

/** Accept is only possible once the changes are on screen. */
async function openConfirmation() {
    const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Accepter" });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
}

/** Accept asks for a confirmation first. */
async function accept() {
    await openConfirmation();
    fireEvent.click(await screen.findByRole("button", { name: "Intégrer la variante" }));
}

const editor = { project_id: "p1", user_id: "ed", role: "Editor", created_at: "", user: null };
const viewer = { project_id: "p1", user_id: "vi", role: "Viewer", created_at: "", user: null };

describe("PullRequestPage (a proposal on screen)", () => {
    beforeEach(() => {
        search = "id=p1&pr=pr1";
    });

    it("shows the proposal with its author, branches and description", async () => {
        renderPage();

        expect(await screen.findByRole("heading", { name: "Louder drop" })).toBeTruthy();
        expect(screen.getByLabelText("vers").parentElement?.textContent).toBe("drop-plus-fortMix original");
        expect(screen.getByText(/^jb · /).textContent).toBe("jb · à l’instant · Demo");
        expect(screen.getByText("Kick +2 dB")).toBeTruthy();
    });

    it("gives the owner Decline and Accept", async () => {
        renderPage();

        expect(await screen.findByRole("button", { name: "Accepter" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Refuser" })).toBeTruthy();
    });

    it("gives an Editor Decline only", async () => {
        renderPage({ me: "ed", collaborators: [editor] });
        expect(await screen.findByRole("button", { name: "Refuser" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull();
    });

    it("gives a Viewer no button", async () => {
        renderPage({ me: "vi", collaborators: [viewer] });
        await screen.findByRole("heading", { name: "Louder drop" });
        expect(screen.queryByRole("button", { name: "Refuser" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull();
    });

    it("shows no button on an accepted proposal", async () => {
        renderPage({ pr: pullRequest({ status: "MERGED", closed_by: "owner", closed_at: new Date().toISOString() }) });
        expect(await screen.findByText("Acceptée")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull();
    });

    it("accepts the proposal after a confirmation and shows it accepted", async () => {
        const fetchMock = renderPage();

        await openConfirmation();
        expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/accept"))).toBe(false);
        fireEvent.click(await screen.findByRole("button", { name: "Intégrer la variante" }));

        expect(await screen.findByText("Acceptée")).toBeTruthy();
        expect(screen.getByText(/drop-plus-fort est maintenant dans le mix original/)).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledWith(
            "http://localhost:8000/pull-requests/pr1/accept",
            expect.objectContaining({ method: "POST" }),
        );
    });

    it("shows what accepting an open proposal would change in the mixer", async () => {
        renderPage();

        expect(await screen.findByRole("heading", { name: "Ce que ça change" })).toBeTruthy();
        expect(await screen.findByText("Volume")).toBeTruthy();
    });

    it("removes the changes once the proposal is accepted", async () => {
        renderPage();
        await screen.findByText("Volume");

        await accept();

        expect(await screen.findByText("Acceptée")).toBeTruthy();
        expect(screen.queryByText("Volume")).toBeNull();
        expect(screen.getByRole("link", { name: "Voir l’historique" })).toBeTruthy();
    });

    it("accepts the source version whose changes are on screen", async () => {
        const fetchMock = renderPage();
        await screen.findByText("Volume");

        await accept();

        await screen.findByText("Acceptée");
        const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/pull-requests/pr1/accept"));
        expect(JSON.parse(request?.[1]?.body as string)).toEqual({ expected_source_head_version_id: "v-feat" });
    });

    it("cannot accept before the reviewed source version has loaded", async () => {
        let resolveDiff!: (response: Response) => void;
        const pending = new Promise<Response>((resolve) => { resolveDiff = resolve; });
        const fetchMock = renderPage({ diff: () => pending });
        const accept = await screen.findByRole("button", { name: "Accepter" });
        expect((accept as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(accept);
        expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/accept"))).toBe(false);
        await act(async () => { resolveDiff(json(mixerDiff)); });
        await waitFor(() => expect((accept as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(accept);
        fireEvent.click(await screen.findByRole("button", { name: "Intégrer la variante" }));
        await screen.findByText("Acceptée");
        const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/accept"));
        expect(JSON.parse(request?.[1]?.body as string)).toEqual({ expected_source_head_version_id: "v-feat" });
    });

    it("cannot accept when loading the review failed", async () => {
        renderPage({ diff: () => json({ detail: "Diff unavailable" }, 503) });
        await screen.findByText("Impossible de charger les changements");
        expect((screen.getByRole("button", { name: "Accepter" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it.each(["no_source_version", "target_moved"])("cannot accept a review in state %s", async (status) => {
        renderPage({ diff: () => json({ status, head_version_id: status === "target_moved" ? "v-feat" : null }) });
        await screen.findByText(/^Pas encore de version|^De nouvelles versions/);
        const accept = await screen.findByRole("button", { name: "Accepter" });
        expect((accept as HTMLButtonElement).disabled).toBe(true);
    });

    it("reloads the changes when the source branch got a new version before accepting", async () => {
        const refusal = "The source branch has new versions since you reviewed the changes: review them before accepting";
        const fetchMock = renderPage({ accept: () => json({ detail: refusal }, 409) });
        await screen.findByText("Volume");

        await accept();

        expect(await screen.findByText("La variante a de nouvelles versions depuis ta lecture. Regarde les changements avant d’accepter.")).toBeTruthy();
        await waitFor(() => expect(diffRequests(fetchMock)).toHaveLength(2));
    });

    it("points an accepted proposal to the target branch's history instead of a diff", async () => {
        const fetchMock = renderPage({ pr: pullRequest({ status: "MERGED", closed_at: new Date().toISOString() }) });

        const link = await screen.findByRole("link", { name: "Voir l’historique" });
        expect(link.getAttribute("href")).toBe("/projects/history?id=p1&branch_id=b-main");
        expect(screen.getByText(/Les changements sont dans une version de l’historique/)).toBeTruthy();
        expect(screen.queryByRole("heading", { name: "Ce que ça change" })).toBeNull();
        expect(diffRequests(fetchMock)).toHaveLength(0);
    });

    it("says a declined proposal changed nothing", async () => {
        const fetchMock = renderPage({ pr: pullRequest({ status: "CLOSED", closed_at: new Date().toISOString() }) });

        expect(await screen.findByText(/Rien n’a changé/)).toBeTruthy();
        expect(screen.queryByRole("link", { name: "Voir l’historique" })).toBeNull();
        expect(diffRequests(fetchMock)).toHaveLength(0);
    });

    it("shows the server's refusal and keeps the proposal open", async () => {
        renderPage({ accept: () => json({ detail: "The target branch has new versions since this pull request was opened: open a new pull request to review them" }, 409) });

        await accept();

        expect(await screen.findByText("Le morceau a changé depuis cette proposition. Ouvre une nouvelle proposition pour comparer.")).toBeTruthy();
        expect(screen.getByText("En attente d’avis")).toBeTruthy();
    });

    it("reloads the proposal when someone else already declined it", async () => {
        let closedElsewhere = false;
        const closed = pullRequest({ status: "CLOSED", closed_by: "ed", closed_at: new Date().toISOString() });
        renderPage({
            accept: () => {
                closedElsewhere = true;
                return json({ detail: "Pull request is already CLOSED" }, 409);
            },
        });
        // The next read of the pull request sees the other user's close.
        const original = vi.mocked(fetch).getMockImplementation()!;
        vi.mocked(fetch).mockImplementation(async (url, init) =>
            closedElsewhere && new URL(String(url)).pathname === "/pull-requests/pr1" ? json(closed) : original(url, init),
        );

        await accept();

        expect(await screen.findByText("Refusée")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull();
    });

    it("marks a deleted source branch", async () => {
        renderPage({ pr: pullRequest({ source_branch: { ...feature, is_deleted: true } }) });
        expect(await screen.findByText(/drop-plus-fort \(supprimée\)/)).toBeTruthy();
    });

    it("says so when the proposal id is missing", async () => {
        search = "id=p1";
        renderPage();
        expect(await screen.findByText("Cette proposition n’existe pas.")).toBeTruthy();
    });
});
