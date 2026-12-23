import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queries";
import { Finder } from "./Finder";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const project = (id: string, name: string, created_at: string, category = "Electronic") => ({
    id,
    name,
    category,
    created_at,
    owner_id: "u1",
    description: null,
    is_public: false,
    tags: null,
    is_deleted: false,
    deleted_at: null,
});

function renderFinder(projects: unknown[] | null, onClose = vi.fn()) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    if (projects) client.setQueryData(queryKeys.projects, projects);
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    render(<Finder open onClose={onClose} />, { wrapper: Wrapper });
    return { onClose };
}

describe("Finder", () => {
    beforeEach(() => push.mockClear());

    it("lists the most recent projects first, then the pages", () => {
        renderFinder([project("a", "Old Sketch", "2026-01-01"), project("b", "Night Bus", "2026-11-01")]);

        const options = screen.getAllByRole("option").map((option) => option.textContent);
        expect(options[0]).toContain("Night Bus");
        expect(options[1]).toContain("Old Sketch");
        expect(options[2]).toContain("Accueil");
    });

    it("puts the projects you opened last before the newest ones", () => {
        localStorage.setItem("stemhub.recent-projects", JSON.stringify(["a"]));
        renderFinder([project("a", "Old Sketch", "2026-01-01"), project("b", "Night Bus", "2026-11-01")]);

        const options = screen.getAllByRole("option").map((option) => option.textContent);
        expect(options[0]).toContain("Old Sketch");
        expect(options[1]).toContain("Night Bus");
        localStorage.clear();
    });

    it("only shows what matches, and says so when nothing does", () => {
        renderFinder([project("b", "Night Bus", "2026-11-01")]);
        const input = screen.getByRole("combobox");

        fireEvent.change(input, { target: { value: "night" } });
        expect(screen.getAllByRole("option")).toHaveLength(1);

        fireEvent.change(input, { target: { value: "zzz" } });
        expect(screen.queryAllByRole("option")).toHaveLength(0);
        expect(screen.getByRole("status").textContent).toContain("Aucun résultat");
    });

    it("opens the highlighted result with the keyboard", () => {
        const { onClose } = renderFinder([project("b", "Night Bus", "2026-11-01")]);
        const input = screen.getByRole("combobox");

        fireEvent.keyDown(input, { key: "ArrowDown" });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(push).toHaveBeenCalledWith("/dashboard");
        expect(onClose).toHaveBeenCalled();
    });

    it("opens a project page", () => {
        renderFinder([project("b", "Night Bus", "2026-11-01")]);

        fireEvent.click(screen.getByRole("option", { name: /Night Bus/ }));

        expect(push).toHaveBeenCalledWith("/projects?id=b");
    });

    it("closes with Escape", () => {
        const { onClose } = renderFinder([]);

        fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });

        expect(onClose).toHaveBeenCalled();
    });

    it("tells a new user how projects get here", () => {
        renderFinder([]);

        expect(screen.getByRole("status").textContent).toContain("Enregistre dans FL Studio");
    });
});
