import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/api";
import { saveAccessToken } from "@/lib/authToken";
import RegisterPage from "../register/page";
import LoginPage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
// these pages as the StemHub desktop app builds them
vi.mock("@/lib/platform", () => ({ IS_DESKTOP: true }));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch: vi.fn() }));
vi.mock("@/lib/authToken", async (original) => ({ ...(await original<typeof import("@/lib/authToken")>()), saveAccessToken: vi.fn() }));

function renderPage(page: ReactNode) {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ToastProvider>{page}</ToastProvider>
        </QueryClientProvider>,
    );
}

describe("sign-in pages in the desktop app", () => {
    it.each([
        ["login", <LoginPage key="login" />],
        ["sign-up", <RegisterPage key="register" />],
    ])("%s offers email only: Google sign-in needs the browser", (_name, page) => {
        renderPage(page);

        expect(screen.queryByRole("button", { name: /Google/ })).toBeNull();
        expect(screen.queryByRole("link", { name: /Google/ })).toBeNull();
        expect(screen.queryByText("or")).toBeNull();
        expect(screen.getByLabelText("Email")).toBeTruthy();
    });

    // auto-save sends nothing once the session has ended
    it.each([
        ["login", <LoginPage key="login" />],
        ["sign-up", <RegisterPage key="register" />],
    ])("%s keeps the user signed in, unless they ask otherwise", async (_name, page) => {
        vi.mocked(apiFetch).mockResolvedValue({ access_token: "token" });
        renderPage(page);
        const fill = (label: string, value: string) => {
            const field = screen.queryByLabelText(label);
            if (field) fireEvent.change(field, { target: { value } });
        };
        fill("Username", "maya");
        fill("Email", "maya@example.com");
        fill("Password", "a long Passw0rd!");
        fill("Confirm password", "a long Passw0rd!");
        const terms = screen.queryByRole("checkbox", { name: /Terms/ });
        if (terms) fireEvent.click(terms);
        await act(async () => void fireEvent.submit(screen.getByLabelText("Email").closest("form")!));

        const login = vi.mocked(apiFetch).mock.calls.find(([path]) => path === "/auth/login");
        expect(JSON.parse(login![1]!.body as string)).toMatchObject({ remember_me: true });
        expect(saveAccessToken).toHaveBeenLastCalledWith("token", { remember: true });
    });
});
