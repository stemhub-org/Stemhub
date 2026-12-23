import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn() }),
    usePathname: () => "/projects",
    useSearchParams: () => new URLSearchParams(),
}));

function renderShell() {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: { "Content-Type": "application/json" } })));
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
        </QueryClientProvider>
    );
    render(<AppShell>page</AppShell>, { wrapper: Wrapper });
}

describe("AppShell", () => {
    it("marks Projects as the current page on a project page", () => {
        renderShell();

        const current = screen.getAllByRole("link", { current: "page" });
        expect(current.every((link) => link.textContent === "Projets")).toBe(true);
    });

    it("opens the finder with / and with Ctrl+K, but not while typing", () => {
        renderShell();

        fireEvent.keyDown(window, { key: "/" });
        expect(screen.getByRole("dialog", { name: "Trouver un projet ou une page" })).toBeTruthy();

        fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
        expect(screen.queryByRole("dialog")).toBeNull();

        fireEvent.keyDown(window, { key: "k", ctrlKey: true });
        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("ignores / typed in a text field", () => {
        renderShell();
        const field = document.createElement("input");
        document.body.appendChild(field);

        fireEvent.keyDown(field, { key: "/" });

        expect(screen.queryByRole("dialog")).toBeNull();
        field.remove();
    });
});
