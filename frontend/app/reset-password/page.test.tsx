import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "../forgot-password/page";
import ResetPasswordPage from "./page";

const answer = (body: unknown, status = 200) => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
};
const open = (page: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>);
const sent = (fetchMock: ReturnType<typeof answer>) => JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as unknown;

describe("ForgotPasswordPage", () => {
    const ask = () => {
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maya@example.com" } });
        fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    };

    it("asks for a link, without saying whether the account exists", async () => {
        const fetchMock = answer({ message: "ok" });
        open(<ForgotPasswordPage />);
        ask();
        expect((await screen.findByRole("status")).textContent).toContain("Si maya@example.com a un compte StemHub");
        expect(fetchMock.mock.calls[0][0]).toContain("/auth/password/forgot");
        expect(sent(fetchMock)).toEqual({ email: "maya@example.com" });
        fireEvent.click(screen.getByRole("button", { name: "Utiliser un autre email" }));
        expect(await screen.findByLabelText("Email")).toBeTruthy();
    });

    it("says why no link could be asked for", async () => {
        answer({ detail: "Too many password reset requests. Try again in 12 minutes." }, 429);
        open(<ForgotPasswordPage />);
        ask();
        expect((await screen.findByRole("alert")).textContent).toContain("Réessaie dans 12");
    });
});

describe("ResetPasswordPage", () => {
    afterEach(() => window.history.replaceState(null, "", "/"));
    const choose = (password: string, confirmation = password) => {
        fireEvent.change(screen.getByLabelText("Nouveau mot de passe"), { target: { value: password } });
        fireEvent.change(screen.getByLabelText("Confirmation"), { target: { value: confirmation } });
        fireEvent.submit(screen.getByLabelText("Nouveau mot de passe").closest("form")!);
    };

    it("changes the password with the link's token", async () => {
        window.history.replaceState(null, "", "/reset-password#token=a.b-c_d.e");
        const fetchMock = answer({ message: "ok" });
        open(<ResetPasswordPage />);
        choose("a-much-better-one");
        expect((await screen.findByRole("status")).textContent).toContain("Ton mot de passe est changé");
        expect(sent(fetchMock)).toEqual({ token: "a.b-c_d.e", new_password: "a-much-better-one" });
        expect(screen.getByRole("link", { name: "Se connecter" }).getAttribute("href")).toBe("/login");
    });

    it("checks the password first", () => {
        const fetchMock = answer({});
        open(<ResetPasswordPage />);
        choose("short");
        expect(screen.getByRole("alert").textContent).toContain("au moins 8 caractères");
        choose("a-much-better-one", "another-one");
        expect(screen.getByRole("alert").textContent).toBe("Les deux mots de passe sont différents.");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("says when the link no longer works, and leads to a new one", async () => {
        answer({ detail: "This link no longer works. Ask for a new one." }, 400);
        open(<ResetPasswordPage />);
        choose("a-much-better-one");
        await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("ne marche plus"));
        expect(screen.getByRole("link", { name: "En recevoir un autre" }).getAttribute("href")).toBe("/forgot-password");
    });
});
