import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NewProjectModal from "./NewProjectModal";
import { ToastProvider } from "./ToastProvider";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function renderModal(onClose = vi.fn()) {
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={new QueryClient()}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    render(<NewProjectModal open onClose={onClose} />, { wrapper: Wrapper });
    return { onClose };
}

describe("NewProjectModal", () => {
    beforeEach(() => push.mockClear());

    it("creates the project with its category and visibility, then opens it", async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "p9", name: "Night Drive" }), { status: 201 }));
        vi.stubGlobal("fetch", fetchMock);
        const { onClose } = renderModal();

        fireEvent.change(screen.getByLabelText("Nom du projet *"), { target: { value: "  Night Drive " } });
        fireEvent.click(screen.getByLabelText("Électronique"));
        fireEvent.click(screen.getByLabelText("Public"));
        fireEvent.click(screen.getByRole("button", { name: "Créer le projet" }));

        await waitFor(() => expect(push).toHaveBeenCalledWith("/projects?id=p9"));
        const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
        const create = calls.find(([url, init]) => url.endsWith("/projects/") && init.method === "POST");
        const body = JSON.parse(create?.[1].body as string);
        expect(body).toEqual({ name: "Night Drive", description: null, category: "Electronic", is_public: true });
        expect(onClose).toHaveBeenCalled();
    });

    it("invites the producers picked, and tells which name couldn't be added", async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (url.endsWith("/collaborators/")) {
                const { username } = JSON.parse(init?.body as string);
                return username === "ghost"
                    ? new Response(JSON.stringify({ detail: "User not found" }), { status: 404 })
                    : new Response(JSON.stringify({ user_id: "u2", role: "Editor" }), { status: 201 });
            }
            return new Response(JSON.stringify({ id: "p9", name: "Night Drive" }), { status: 201 });
        });
        vi.stubGlobal("fetch", fetchMock);
        renderModal();

        fireEvent.change(screen.getByLabelText("Nom du projet *"), { target: { value: "Night Drive" } });
        for (const name of ["mika.wav", "ghost"]) {
            fireEvent.change(screen.getByPlaceholderText("Son nom d’utilisateur StemHub"), { target: { value: name } });
            fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
        }
        fireEvent.click(screen.getByRole("button", { name: "Créer le projet" }));

        await waitFor(() => expect(push).toHaveBeenCalledWith("/projects?id=p9"));
        const invited = (fetchMock.mock.calls as unknown as [string, RequestInit][]).filter(([url]) => url.endsWith("/projects/p9/collaborators/"));
        expect(invited).toHaveLength(2);
        expect(await screen.findByText("Night Drive est prêt. 1 personne invitée.")).toBeTruthy();
        expect(screen.getByText(/Impossible d’inviter ghost.*Ce compte n’existe pas/)).toBeTruthy();
    });

    it("can't create a project without a name", () => {
        renderModal();

        expect(screen.getByRole("button", { name: "Créer le projet" }).hasAttribute("disabled")).toBe(true);
    });

    it("shows why the creation failed and stays open", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "Name already used" }), { status: 400 })));
        const { onClose } = renderModal();

        fireEvent.change(screen.getByLabelText("Nom du projet *"), { target: { value: "Night Drive" } });
        fireEvent.click(screen.getByRole("button", { name: "Créer le projet" }));

        expect((await screen.findByRole("alert")).textContent).toContain("Name already used");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("closes with Escape", () => {
        const { onClose } = renderModal();

        fireEvent.keyDown(window, { key: "Escape" });

        expect(onClose).toHaveBeenCalled();
    });
});
