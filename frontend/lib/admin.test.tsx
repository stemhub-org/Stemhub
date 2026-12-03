import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_PAGE_SIZE, useAdminUsers, useToggleActive } from "./admin";
import { API_URL } from "./api";

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderWithClient<T>(hook: () => T) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(hook, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    });
    return { client, result };
}

describe("useAdminUsers", () => {
    it("asks for the requested page of accounts", async () => {
        const fetchMock = vi.fn(async () => json([]));
        vi.stubGlobal("fetch", fetchMock);
        const { result } = renderWithClient(() => useAdminUsers(2));

        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(fetchMock).toHaveBeenCalledWith(
            `${API_URL}/api/admin/users?limit=${ADMIN_PAGE_SIZE}&offset=${2 * ADMIN_PAGE_SIZE}`,
            expect.anything(),
        );
    });
});

describe("useToggleActive", () => {
    it("patches the account and refreshes every admin view", async () => {
        const fetchMock = vi.fn(async () => json({ id: "u2", is_active: false }));
        vi.stubGlobal("fetch", fetchMock);
        const { client, result } = renderWithClient(() => useToggleActive());
        const invalidate = vi.spyOn(client, "invalidateQueries");

        await result.current.mutateAsync("u2");

        expect(fetchMock).toHaveBeenCalledWith(
            `${API_URL}/api/admin/users/u2/toggle-active`,
            expect.objectContaining({ method: "PATCH" }),
        );
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin"] });
    });
});
