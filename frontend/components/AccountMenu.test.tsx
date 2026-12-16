import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { API_URL } from "@/lib/api";
import { queryKeys } from "@/lib/queries";
import { AccountMenu } from "./AccountMenu";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/dashboard" }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark", setTheme: vi.fn() }) }));

function renderMenu(client: QueryClient, inAdmin = false) {
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return render(<AccountMenu inAdmin={inAdmin} />, { wrapper: Wrapper });
}

function signedIn(isAdmin: boolean) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(queryKeys.currentUser, { id: "u1", username: "jb", is_admin: isAdmin });
    return client;
}

describe("AccountMenu logout", () => {
    it("signs out, forgets the cached user data and goes to the login page", async () => {
        const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
        vi.stubGlobal("fetch", fetchMock);
        localStorage.setItem("access_token", "tok");
        const client = new QueryClient();
        client.setQueryData(queryKeys.currentUser, { id: "u1", username: "jb" });

        renderMenu(client);
        fireEvent.click(screen.getByRole("button", { name: "Log out" }));

        await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
        expect(fetchMock).toHaveBeenCalledWith(`${API_URL}/auth/logout`, expect.objectContaining({ method: "POST" }));
        expect(localStorage.getItem("access_token")).toBeNull();
        expect(client.getQueryData(queryKeys.currentUser)).toBeUndefined();
    });

    it("still signs out locally when the server can't be reached", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
        localStorage.setItem("access_token", "tok");

        renderMenu(new QueryClient());
        fireEvent.click(screen.getByRole("button", { name: "Log out" }));

        await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
        expect(localStorage.getItem("access_token")).toBeNull();
    });
});

describe("AccountMenu", () => {
    it("shows the real storage used and no plan to buy", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response(JSON.stringify({ total_bytes: 1.5 * 1024 ** 3, projects: [] }), {
                headers: { "Content-Type": "application/json" },
            })),
        );

        renderMenu(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

        expect(await screen.findByText("1.5 GB used")).toBeTruthy();
        expect(screen.getByText("Free during the beta")).toBeTruthy();
        expect(screen.queryByText(/Pro Plan/)).toBeNull();
    });

    it("links to the admin pages for admins only, and not from inside them", () => {
        const { unmount } = renderMenu(signedIn(true));
        expect(screen.getByRole("link", { name: "Admin" }).getAttribute("href")).toBe("/admin");
        expect(screen.getByRole("link", { name: "Profile" }).getAttribute("href")).toBe("/dashboard/profile");
        unmount();

        const second = renderMenu(signedIn(false));
        expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
        second.unmount();

        renderMenu(signedIn(true), true);
        // inside admin, the bar's mode switch is the way back
        expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
    });

    it("keeps the theme switch with its Night and Day ends", () => {
        renderMenu(signedIn(false));
        expect(screen.getByRole("group", { name: "Theme" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Night" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Day" })).toBeTruthy();
    });
});
