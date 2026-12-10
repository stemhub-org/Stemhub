import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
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
        expect(current.every((link) => link.textContent === "Projects")).toBe(true);
    });
});
