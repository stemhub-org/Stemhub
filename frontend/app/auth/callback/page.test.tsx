import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { rememberAppSignIn } from "@/lib/appSignIn";
import AuthCallback from "./page";

const router = { push: vi.fn() };
const params = new URLSearchParams("token=tok");
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => params }));

const open = () => render(<ToastProvider><AuthCallback /></ToastProvider>);

describe("AuthCallback", () => {
    beforeEach(() => router.push.mockReset());

    it("signs in with Google's answer and opens the dashboard", async () => {
        open();
        await waitFor(() => expect(router.push).toHaveBeenCalledExactlyOnceWith("/dashboard"));
        expect(sessionStorage.getItem("access_token")).toBe("tok");
    });

    it("goes back to the desktop app that sent the user here", async () => {
        rememberAppSignIn("c".repeat(43));
        open();
        await waitFor(() => expect(router.push).toHaveBeenCalledExactlyOnceWith(`/auth/app?challenge=${"c".repeat(43)}`));
    });
});
