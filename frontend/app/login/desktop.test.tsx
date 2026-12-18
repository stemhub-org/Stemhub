import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import RegisterPage from "../register/page";
import LoginPage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
// these pages as the StemHub desktop app builds them
vi.mock("@/lib/platform", () => ({ IS_DESKTOP: true }));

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
});
