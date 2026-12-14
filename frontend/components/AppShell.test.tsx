import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push }),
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
        expect(current.every((link) => link.getAttribute("href") === "/dashboard/projects")).toBe(true);
    });

    it("switches pages with the number keys, but not while typing", () => {
        renderShell();

        fireEvent.keyDown(window, { key: "3" });
        expect(push).toHaveBeenCalledWith("/dashboard/explore");

        push.mockClear();
        const input = document.createElement("input");
        document.body.append(input);
        fireEvent.keyDown(input, { key: "1" });
        expect(push).not.toHaveBeenCalled();
        input.remove();
    });
});
