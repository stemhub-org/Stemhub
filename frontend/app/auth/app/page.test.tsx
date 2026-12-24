import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { homeAfterSignIn, openApp } from "@/lib/appSignIn";
import AppSignInPage from "./page";

const CHALLENGE = "c".repeat(43);
const router = { push: vi.fn(), replace: vi.fn() };
let query = "";
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams(query) }));
vi.mock("@/lib/appSignIn", async (original) => ({ ...(await original<typeof import("@/lib/appSignIn")>()), openApp: vi.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function open(answers: Record<string, () => Response>) {
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
        const path = Object.keys(answers).find((end) => String(url).endsWith(end));
        return path ? answers[path]() : json({ message: "ok" });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <AppSignInPage />
        </QueryClientProvider>,
    );
    return fetchMock;
}

const ME = { "/auth/me": () => json({ id: "u1", username: "maya", email: "maya@example.com" }) };

describe("AppSignInPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        query = `challenge=${CHALLENGE}`;
    });

    it("says who is signed in, and opens the app on a click only", async () => {
        const fetchMock = open({ ...ME, "/auth/app/code": () => json({ code: "a.b.c" }) });
        const button = await screen.findByRole("button", { name: /Ouvrir StemHub/ });
        expect(screen.getByText("maya@example.com")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        fireEvent.click(button);

        await waitFor(() => expect(openApp).toHaveBeenCalledWith("a.b.c"));
        expect(JSON.parse(fetchMock.mock.calls[1][1]!.body as string)).toEqual({ challenge: CHALLENGE });
        expect(screen.getByRole("status").textContent).toContain("Ferme cet onglet");
    });

    it("signs in first when nobody is, then comes back", async () => {
        open({ "/auth/me": () => json({ detail: "Could not validate credentials" }, 401) });
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
        expect(homeAfterSignIn()).toBe(`/auth/app?challenge=${CHALLENGE}`);
    });

    it("signs in again when the session ended while the page was open", async () => {
        open({ ...ME, "/auth/app/code": () => json({ detail: "Could not validate credentials" }, 401) });
        fireEvent.click(await screen.findByRole("button", { name: /Ouvrir StemHub/ }));
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
        expect(homeAfterSignIn()).toBe(`/auth/app?challenge=${CHALLENGE}`);
    });

    it("lets the user take another account", async () => {
        const fetchMock = open(ME);
        fireEvent.click(await screen.findByRole("button", { name: "Utiliser un autre compte" }));
        await waitFor(() => expect(router.push).toHaveBeenCalledWith("/login"));
        expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/auth/logout"))).toBe(true);
        expect(homeAfterSignIn()).toBe(`/auth/app?challenge=${CHALLENGE}`);
    });

    it("refuses a link that isn't the app's, without asking anything", () => {
        query = "challenge=nope";
        const fetchMock = open(ME);
        expect(screen.getByRole("alert").textContent).toContain("incomplet");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("says what went wrong", async () => {
        open({ ...ME, "/auth/app/code": () => json({ detail: "Not now" }, 503) });
        fireEvent.click(await screen.findByRole("button", { name: /Ouvrir StemHub/ }));
        expect((await screen.findByRole("alert")).textContent).toBe("Not now");
        expect(openApp).not.toHaveBeenCalled();
    });

    it("offers to try again when StemHub can't be reached", async () => {
        const fetchMock = open({ "/auth/me": () => json({ detail: "Down" }, 503) });
        fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        expect(router.replace).not.toHaveBeenCalled();
    });
});
