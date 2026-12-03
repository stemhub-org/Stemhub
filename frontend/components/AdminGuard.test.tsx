import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queries";
import AdminGuard from "./AdminGuard";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

function renderGuard(user: { id: string; is_admin: boolean }) {
    const client = new QueryClient();
    client.setQueryData(queryKeys.currentUser, user);
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return render(<AdminGuard>Admin overview</AdminGuard>, { wrapper: Wrapper });
}

describe("AdminGuard", () => {
    beforeEach(() => {
        replace.mockReset();
        localStorage.setItem("access_token", "tok");
    });

    it("shows the admin pages to an admin", () => {
        renderGuard({ id: "u1", is_admin: true });

        expect(screen.getByText("Admin overview")).toBeTruthy();
        expect(replace).not.toHaveBeenCalled();
    });

    it("sends anyone else back to the app", async () => {
        renderGuard({ id: "u2", is_admin: false });

        expect(screen.queryByText("Admin overview")).toBeNull();
        await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    });
});
