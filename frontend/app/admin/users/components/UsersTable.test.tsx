import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { API_URL } from "@/lib/api";
import type { AdminUser } from "@/types/admin";
import { UsersTable } from "./UsersTable";

const user = (id: string, username: string, extra: Partial<AdminUser> = {}) =>
    ({ id, username, email: `${username}@stemhub.fr`, is_admin: false, is_active: true, project_count: 2, ...extra }) as AdminUser;

function renderTable(users: AdminUser[]) {
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={new QueryClient()}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    return render(<UsersTable users={users} currentUserId="me" />, { wrapper: Wrapper });
}

describe("UsersTable", () => {
    it("leaves your own account without actions", () => {
        renderTable([user("me", "dryssko", { is_admin: true })]);

        expect(screen.getByText("Toi")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Désactiver" })).toBeNull();
    });

    it("asks before deactivating an account, then tells it's done", async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "u2", is_active: false }), { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);
        renderTable([user("u2", "mika")]);

        fireEvent.click(screen.getByRole("button", { name: "Désactiver" }));
        expect(fetchMock).not.toHaveBeenCalled();

        const dialog = screen.getByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Désactiver" }));

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith(`${API_URL}/api/admin/users/u2/toggle-active`, expect.objectContaining({ method: "PATCH" })),
        );
        expect(await screen.findByText("mika ne peut plus se connecter.")).toBeTruthy();
    });
});
