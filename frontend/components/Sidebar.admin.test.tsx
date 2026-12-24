import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queries";
import Sidebar from "./Sidebar";

const pathname = vi.hoisted(() => ({ current: "/admin/users" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current, useRouter: () => ({ push: vi.fn() }) }));

function renderSidebar(isAdmin: boolean) {
    const client = new QueryClient();
    client.setQueryData(queryKeys.currentUser, { id: "u1", username: "jb", is_admin: isAdmin });
    return render(<Sidebar />, {
        wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
}

describe("Sidebar admin", () => {
    it("shows the admin pages and a way back on an admin page", () => {
        pathname.current = "/admin/users";
        renderSidebar(true);

        expect(screen.getByRole("link", { name: "Utilisateurs" }).getAttribute("aria-current")).toBe("page");
        expect(screen.getByRole("link", { name: "Retour à l’app" }).getAttribute("href")).toBe("/dashboard");
        expect(screen.queryByRole("link", { name: "projets" })).toBeNull();
    });

    it("links to the admin pages from the app for admins only", () => {
        pathname.current = "/dashboard";
        const { unmount } = renderSidebar(true);
        expect(screen.getByRole("link", { name: "Admin" }).getAttribute("href")).toBe("/admin");
        unmount();

        renderSidebar(false);
        expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
    });
});
