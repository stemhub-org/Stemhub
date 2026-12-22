import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it, vi } from "vitest";
import { clearAccessToken, getAccessToken, saveAccessToken } from "@/lib/authToken";
import { routes } from "./routes";

it("keeps the web pages' token in the app, never in the page's storage", () => {
    saveAccessToken("tok", { remember: true });
    expect(window.stemhub.session.save).toHaveBeenCalledWith("tok", true);
    expect(getAccessToken()).toBe("tok");
    expect(localStorage.length + sessionStorage.length).toBe(0);
    clearAccessToken();
    expect(getAccessToken()).toBeNull();
});

it("hands the app the session of a sign-in on the web's login page", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
        String(url).endsWith("/auth/login")
            ? new Response(JSON.stringify({ access_token: "from-login" }), { status: 200 })
            : new Response("[]", { status: 200 }),
    ));
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/login"] })} />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "producer@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "not-a-real-one" } });
    fireEvent.click(screen.getByLabelText("Remember me for 30 days"));
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => expect(window.stemhub.session.save).toHaveBeenCalledWith("from-login", true));
});
