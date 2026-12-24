import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queries";
import { NavBar } from "./NavBar";

const route = vi.hoisted(() => ({ pathname: "/dashboard", search: "" }));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn() }),
    usePathname: () => route.pathname,
    useSearchParams: () => new URLSearchParams(route.search),
}));
const theme = vi.hoisted(() => ({ resolved: "dark" as string | undefined }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: theme.resolved, setTheme: vi.fn() }) }));

function client(isAdmin = false) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queryClient.setQueryData(queryKeys.currentUser, { id: "u1", username: "jb", is_admin: isAdmin, avatar_url: null });
    return queryClient;
}

function renderBar(path: string, { folded = false, isAdmin = false, search = "" } = {}) {
    route.pathname = path;
    route.search = search;
    const queryClient = client(isAdmin);
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return { queryClient, ...render(<NavBar folded={folded} />, { wrapper: Wrapper }) };
}

describe("NavBar", () => {
    it("links the logo home and marks the open page", () => {
        renderBar("/projects/history");

        const home = screen.getByRole("link", { name: "StemHub home" });
        expect(home.getAttribute("href")).toBe("/dashboard");
        expect(home.querySelector("svg")).not.toBeNull();
        const main = screen.getByRole("navigation", { name: "Main" });
        expect(within(main).getByRole("link", { current: "page" }).getAttribute("href")).toBe("/dashboard/projects");
        expect(screen.getAllByRole("button", { name: "New project" }).length).toBeGreaterThan(0);
    });

    it("shows the open project's name on its screen", async () => {
        const { queryClient } = renderBar("/projects", { search: "id=p1" });
        queryClient.setQueryData(queryKeys.projectSummary("p1", null), { summary: { project: { name: "Late night demo" } }, branchId: null });

        // one screen for the phone, one for the folded bar on a computer
        expect(await screen.findAllByText("Late night demo")).toHaveLength(2);
    });

    it("shows the admin pages on an admin page, without New project", () => {
        renderBar("/admin/users", { isAdmin: true });

        const admin = screen.getByRole("navigation", { name: "Admin" });
        expect(within(admin).getByRole("link", { current: "page" }).getAttribute("href")).toBe("/admin/users");
        expect(within(screen.getAllByRole("group", { name: "Mode" })[0]).getByRole("button", { name: "Studio" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "New project" })).toBeNull();
    });

    it("opens the account panel from the avatar and closes it with Escape", () => {
        renderBar("/dashboard");
        const avatar = screen.getByRole("button", { name: "Account: jb" });

        fireEvent.click(avatar);
        expect(avatar.getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByRole("button", { name: "Se déconnecter" })).toBeTruthy();

        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByRole("button", { name: "Se déconnecter" })).toBeNull();
        expect(document.activeElement).toBe(avatar);
    });

    it("keeps the phone menu short: the pages, New project and the account in one line", () => {
        renderBar("/dashboard");
        fireEvent.click(screen.getByRole("button", { name: "Open menu" }));

        expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(2);
        expect(screen.getByRole("link", { name: /jb/ }).getAttribute("href")).toBe("/dashboard/profile");
        expect(screen.getByRole("button", { name: "Se déconnecter" })).toBeTruthy();
        expect(screen.queryByText("Stockage")).toBeNull();
    });

    it("hides the pages while folded, until asked for them", () => {
        renderBar("/dashboard", { folded: true });
        const show = screen.getByRole("button", { name: "Show the menu" });
        expect(screen.getByRole("navigation", { name: "Main" }).closest("[inert]")).not.toBeNull();

        fireEvent.click(show);
        expect(screen.getByRole("navigation", { name: "Main" }).closest("[inert]")).toBeNull();
    });

    it("renders the same HTML before hydration whatever the theme", () => {
        route.pathname = "/dashboard";
        const html = (resolved: string | undefined) => {
            theme.resolved = resolved;
            return renderToString(
                <QueryClientProvider client={new QueryClient()}>
                    <NavBar folded={false} />
                </QueryClientProvider>
            );
        };
        const server = html(undefined);

        expect(html("dark")).toBe(server);
        expect(html("light")).toBe(server);
    });
});
