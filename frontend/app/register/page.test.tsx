import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { API_URL } from "@/lib/api";
import { rememberAppSignIn } from "@/lib/appSignIn";
import RegisterPage from "./page";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderPage() {
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={new QueryClient()}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    return render(<RegisterPage />, { wrapper: Wrapper });
}

function submitRegister({
    username = "jboshra",
    password = "secret123",
    confirmPassword = password,
    acceptTerms = true,
}: { username?: string; password?: string; confirmPassword?: string; acceptTerms?: boolean } = {}) {
    renderPage();
    fireEvent.change(screen.getByLabelText("Nom d’utilisateur"), { target: { value: username } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jb@stemhub.io" } });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: password } });
    fireEvent.change(screen.getByLabelText("Confirmation"), { target: { value: confirmPassword } });
    if (acceptTerms) fireEvent.click(screen.getByRole("checkbox", { name: /J’accepte les conditions/ }));
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
}

describe("RegisterPage", () => {
    beforeEach(() => push.mockReset());

    it("creates the account, signs in with it and opens the dashboard", async () => {
        const fetchMock = vi.fn(async (url: string) =>
            url.endsWith("/auth/login") ? json({ access_token: "tok", token_type: "bearer" }) : json({ id: "u1" }, 201),
        );
        vi.stubGlobal("fetch", fetchMock);

        submitRegister();

        await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
        expect(sessionStorage.getItem("access_token")).toBe("tok");
        expect(fetchMock).toHaveBeenCalledWith(
            `${API_URL}/auth/register`,
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({ username: "jboshra", email: "jb@stemhub.io", password: "secret123", accept_terms: true }),
            }),
        );
    });

    it("goes back to the desktop app that sent the user here", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json({ access_token: "tok", token_type: "bearer" })));
        rememberAppSignIn("c".repeat(43));
        submitRegister();
        await waitFor(() => expect(push).toHaveBeenCalledWith(`/auth/app?challenge=${"c".repeat(43)}`));
    });

    it("sends a new account to the login page when signing in right after fails", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => (url.endsWith("/auth/login") ? json({ detail: "Try later" }, 503) : json({ id: "u1" }, 201))),
        );

        submitRegister();

        await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    });

    it("shows the backend's message under the field it is about", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json({ detail: "Username already taken" }, 400)));

        submitRegister();

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toBe("Ce nom d’utilisateur est déjà pris.");
        expect(alert.id).toBe("register-username-error");
        expect(screen.getByLabelText("Nom d’utilisateur").getAttribute("aria-invalid")).toBe("true");
    });

    it("shows the backend's validation message", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json({ detail: [{ msg: "value is not a valid email address" }] }, 422)));

        submitRegister();

        expect((await screen.findByRole("alert")).textContent).toBe("value is not a valid email address");
        expect(push).not.toHaveBeenCalled();
    });

    it("checks that the passwords match before calling the server", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        submitRegister({ confirmPassword: "different" });

        expect((await screen.findByRole("alert")).textContent).toBe("Les deux mots de passe sont différents.");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        [{ password: "short" }, "Le mot de passe doit faire au moins 8 caractères."],
        [{ password: "x".repeat(73) }, "Le mot de passe est trop long (72 octets au maximum)."],
        [{ username: "jb" }, "Le nom d’utilisateur doit faire entre 3 et 32 caractères."],
        [{ acceptTerms: false }, "Accepte les conditions et la politique de confidentialité pour continuer."],
    ])("refuses %o before calling the server", async (fields, message) => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        submitRegister(fields);

        expect((await screen.findByRole("alert")).textContent).toBe(message);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("lets password managers fill and save the account", () => {
        renderPage();
        expect(screen.getByLabelText("Nom d’utilisateur").getAttribute("autocomplete")).toBe("username");
        expect(screen.getByLabelText("Email").getAttribute("autocomplete")).toBe("email");
        expect(screen.getByLabelText("Mot de passe").getAttribute("autocomplete")).toBe("new-password");
        expect(screen.getByLabelText("Confirmation").getAttribute("autocomplete")).toBe("new-password");
    });

    it("links the terms and privacy policy in a new tab, so the form is kept", () => {
        renderPage();
        for (const [name, href] of [["conditions", "/terms"], ["politique de confidentialité", "/privacy"]]) {
            const link = screen.getByRole("link", { name });
            expect(link.getAttribute("href")).toBe(href);
            expect(link.getAttribute("target")).toBe("_blank");
        }
    });
});
