import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queries";
import { ProjectBreadcrumb } from "./ProjectBreadcrumb";

const location = vi.hoisted(() => ({ pathname: "/projects/history", search: "id=p1" }));
vi.mock("next/navigation", () => ({
    usePathname: () => location.pathname,
    useSearchParams: () => new URLSearchParams(location.search),
}));

function renderBreadcrumb() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(queryKeys.projectSummary("p1", null), { summary: { project: { name: "Night Bus" } }, branchId: "" });
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return render(<ProjectBreadcrumb />, { wrapper: Wrapper });
}

describe("ProjectBreadcrumb", () => {
    beforeEach(() => {
        location.search = "id=p1";
    });

    it("links back up from a project's history", () => {
        location.pathname = "/projects/history";
        renderBreadcrumb();

        expect(screen.getByRole("link", { name: "Projets" }).getAttribute("href")).toBe("/dashboard/projects");
        expect(screen.getByRole("link", { name: "Night Bus" }).getAttribute("href")).toBe("/projects?id=p1");
        expect(screen.getByText("Versions").getAttribute("aria-current")).toBe("page");
    });

    it.each([
        ["pull-requests", "Propositions"],
        ["sounds", "Sons"],
        ["settings", "Réglages"],
    ])("names the %s tab after the project", (tab, label) => {
        location.pathname = "/projects";
        location.search = `id=p1&tab=${tab}`;
        renderBreadcrumb();

        expect(screen.getByRole("link", { name: "Night Bus" }).getAttribute("href")).toBe("/projects?id=p1");
        expect(screen.getByText(label).getAttribute("aria-current")).toBe("page");
    });

    it("leads from a proposal back to the Proposals tab", () => {
        location.pathname = "/projects/pull-requests";
        location.search = "id=p1&pr=pr1";
        renderBreadcrumb();

        expect(screen.getByRole("link", { name: "Propositions" }).getAttribute("href")).toBe("/projects?id=p1&tab=pull-requests");
        expect(screen.getByText("Proposition").getAttribute("aria-current")).toBe("page");
    });

    it("ends on the project name on the project page itself", () => {
        location.pathname = "/projects";
        renderBreadcrumb();

        expect(screen.getByText("Night Bus").getAttribute("aria-current")).toBe("page");
        expect(screen.queryByRole("link", { name: "Night Bus" })).toBeNull();
    });

    it("shows a neutral placeholder, not a fake name, while the project loads", () => {
        location.pathname = "/projects";
        vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
        const client = new QueryClient();
        render(<ProjectBreadcrumb />, {
            wrapper: ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        });

        expect(screen.getByRole("status", { name: "Chargement du projet" })).toBeTruthy();
        expect(screen.queryByText("Tes")).toBeNull();
    });

    it("shows where you are in the admin pages", () => {
        location.pathname = "/admin/users";
        renderBreadcrumb();

        expect(screen.getByRole("link", { name: "Accueil" }).getAttribute("href")).toBe("/dashboard");
        expect(screen.getByRole("link", { name: "Admin" }).getAttribute("href")).toBe("/admin");
        expect(screen.getByText("Utilisateurs").getAttribute("aria-current")).toBe("page");
    });

    it("shows nothing outside the project pages", () => {
        location.pathname = "/dashboard";
        const { container } = renderBreadcrumb();

        expect(container.textContent).toBe("");
    });
});
