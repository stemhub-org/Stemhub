import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import ProjectPage from "./page";

let search = "id=p1";
vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(search),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    usePathname: () => "/projects",
}));

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    return render(<ProjectPage />, { wrapper: Wrapper });
}

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("ProjectPage", () => {
    beforeEach(() => {
        search = "id=p1";
    });

    it("explains a missing project id", async () => {
        search = "";
        vi.stubGlobal("fetch", vi.fn());

        renderPage();

        expect((await screen.findByRole("alert")).textContent).toContain("Ce lien ne mène à aucun projet");
    });

    it("shows why the project failed to load and retries it", async () => {
        let summaryCalls = 0;
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => {
                if (url.includes("/summary")) {
                    summaryCalls += 1;
                    return json({ detail: "Project not found" }, 404);
                }
                return json({});
            }),
        );

        renderPage();

        expect((await screen.findByRole("alert")).textContent).toContain("Ce projet n’existe pas");

        fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

        await waitFor(() => expect(summaryCalls).toBe(2));
    });

    it("opens a public project on the song for someone who doesn't work on it", async () => {
        const project = { id: "p1", name: "Night Drive", description: null, category: "House", is_public: true, owner: { id: "u1", username: "jb" } };
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => {
                if (url.includes("/summary")) return json({ project, branches: [], recent_versions: [], latest_version_id: null, has_preview: false });
                if (url.endsWith("/auth/me")) return json({ id: "visitor", username: "visitor" });
                return json([]);
            }),
        );

        renderPage();

        expect(await screen.findByRole("heading", { name: "Night Drive" })).toBeTruthy();
        expect(screen.queryByRole("navigation", { name: "Projet" })).toBeNull();
        expect(screen.queryByRole("link", { name: "Propositions" })).toBeNull();
    });

    describe("tabs", () => {
        const summary = {
            project: { id: "p1", name: "Night Drive", description: null, owner: { id: "u1", username: "jb" } },
            branches: [{ id: "b-main", name: "main" }],
            recent_versions: [],
            latest_version_id: null,
            has_preview: false,
        };
        const stubApi = (me: string) =>
            vi.stubGlobal(
                "fetch",
                vi.fn(async (url: string) => {
                    if (url.includes("/summary")) return json(summary);
                    if (url.endsWith("/auth/me")) return json({ id: me, username: me });
                    if (url.includes("/activity")) return json({ daily_activity: [], total_versions: 2, total_contributors: 1 });
                    return json([]);
                }),
            );

        it("link to their own URL, Versions included", async () => {
            stubApi("u1");
            renderPage();

            expect((await screen.findByRole("link", { name: "Versions" })).getAttribute("href")).toBe("/projects/history?id=p1");
            expect(screen.getByRole("link", { name: "Propositions" }).getAttribute("href")).toBe("/projects?id=p1&tab=pull-requests");
            expect(screen.getByRole("link", { name: "Morceau" }).getAttribute("aria-current")).toBe("page");
        });

        it("open the tab named in the URL", async () => {
            search = "id=p1&tab=pull-requests";
            stubApi("u1");
            renderPage();

            expect((await screen.findByRole("link", { name: /Propositions/ })).getAttribute("aria-current")).toBe("page");
        });

        it("keep Settings for the owner only", async () => {
            search = "id=p1&tab=settings";
            stubApi("u2");
            renderPage();

            await screen.findByRole("link", { name: "Versions" });
            await waitFor(() => expect(screen.queryByRole("link", { name: "Réglages" })).toBeNull());
            expect(screen.getByRole("link", { name: "Morceau" }).getAttribute("aria-current")).toBe("page");
        });
    });
});
