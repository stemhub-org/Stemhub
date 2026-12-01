import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NewProjectModal from "./NewProjectModal";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function renderModal(onClose = vi.fn()) {
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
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

        fireEvent.change(screen.getByLabelText("Project name *"), { target: { value: "  Night Drive " } });
        fireEvent.click(screen.getByLabelText("Electronic"));
        fireEvent.click(screen.getByLabelText("Public"));
        fireEvent.click(screen.getByRole("button", { name: "Create project" }));

        await waitFor(() => expect(push).toHaveBeenCalledWith("/projects?id=p9"));
        const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
        expect(body).toEqual({ name: "Night Drive", description: null, category: "Electronic", is_public: true });
        expect(onClose).toHaveBeenCalled();
    });

    it("can't create a project without a name", () => {
        renderModal();

        expect(screen.getByRole("button", { name: "Create project" }).hasAttribute("disabled")).toBe(true);
    });

    it("shows why the creation failed and stays open", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "Name already used" }), { status: 400 })));
        const { onClose } = renderModal();

        fireEvent.change(screen.getByLabelText("Project name *"), { target: { value: "Night Drive" } });
        fireEvent.click(screen.getByRole("button", { name: "Create project" }));

        expect((await screen.findByRole("alert")).textContent).toContain("Name already used");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("closes with Escape", () => {
        const { onClose } = renderModal();

        fireEvent.keyDown(window, { key: "Escape" });

        expect(onClose).toHaveBeenCalled();
    });
});
