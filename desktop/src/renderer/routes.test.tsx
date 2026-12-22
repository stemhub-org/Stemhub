import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, type RouteObject } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { routes, WEB_ONLY_PATHS } from "./routes";
import { WebOnlyPage } from "./WebOnlyPage";

function paths(list: RouteObject[], parent = ""): string[] {
    return list.flatMap((route) => {
        const path = route.index ? parent : route.path ? (route.path.startsWith("/") ? route.path : `${parent}/${route.path}`) : parent;
        return [...(route.path || route.index ? [path] : []), ...paths(route.children ?? [], path)];
    });
}

describe("routes", () => {
    it("has the web app's signed-in and sign-in pages on their web paths", () => {
        expect(new Set(paths(routes))).toEqual(
            new Set([
                "/",
                "/login",
                "/register",
                "/dashboard",
                "/dashboard/explore",
                "/dashboard/profile",
                "/dashboard/projects",
                "/dashboard/settings",
                "/projects",
                "/projects/history",
                "/projects/pull-requests",
                "/projects/changes",
                "/admin",
                "/admin/users",
                ...WEB_ONLY_PATHS,
                // anything else: back to the dashboard
                "/*",
            ]),
        );
    });
});

describe("WebOnlyPage", () => {
    function Where() {
        return <p data-testid="where">{useLocation().pathname}</p>;
    }

    it("opens the page in the browser and stays in the app", () => {
        const open = vi.spyOn(window, "open").mockImplementation(() => null);
        render(
            <MemoryRouter initialEntries={["/privacy?section=cookies"]}>
                <Routes>
                    <Route path="/privacy" element={<WebOnlyPage />} />
                    <Route path="*" element={<Where />} />
                </Routes>
            </MemoryRouter>,
        );

        expect(open).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledWith("/privacy?section=cookies", "_blank");
        expect(screen.getByTestId("where").textContent).toBe("/dashboard");
    });
});
