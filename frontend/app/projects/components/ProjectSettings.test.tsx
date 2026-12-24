import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import type { ProjectDetail } from "@/types/project";
import { ProjectSettings } from "./ProjectSettings";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const project: ProjectDetail = {
    id: "p1",
    name: "Night Bus",
    description: "Late drive",
    category: "Electronic",
    is_public: false,
    created_at: "2026-11-01T00:00:00Z",
    owner: { id: "owner", username: "owner" },
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderSettings(fetch: ReturnType<typeof vi.fn>, currentUserId = "owner") {
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<ProjectSettings project={project} currentUserId={currentUserId} />, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                <ToastProvider>{children}</ToastProvider>
            </QueryClientProvider>
        ),
    });
}

const sent = (fetch: ReturnType<typeof vi.fn>, method: string) =>
    fetch.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === method) as [string, RequestInit] | undefined;

describe("ProjectSettings", () => {
    it("invites with the chosen access and lists the new collaborator", async () => {
        let added = false;
        const fetch = vi.fn(async (_: string, init?: RequestInit) => {
            if (init?.method === "POST") {
                added = true;
                return json({});
            }
            return json(added ? [{ user_id: "editor", role: "Editor", created_at: "2026-11-20T12:00:00Z", user: { username: "producer", email: "p@example.com" } }] : []);
        });
        renderSettings(fetch);

        fireEvent.change(screen.getByLabelText("Inviter par nom d’utilisateur"), { target: { value: "producer" } });
        fireEvent.click(screen.getByRole("combobox", { name: "Accès" }));
        fireEvent.click(screen.getByRole("option", { name: /Édition/ }));
        fireEvent.click(screen.getByRole("button", { name: "Inviter" }));

        expect(await screen.findByText(/^producer a rejoint le projet \(accès\s: Édition\)\.$/)).toBeTruthy();
        expect(await screen.findByText(/Membre depuis le 20\/11\/2026/)).toBeTruthy();
        // the owner sees who works on the project, not their private email
        expect(screen.queryByText("p@example.com")).toBeNull();
        expect(JSON.parse(sent(fetch, "POST")?.[1].body as string)).toEqual({ username: "producer", role: "Editor" });
    });

    it("shows nothing to a collaborator", () => {
        const fetch = vi.fn();
        const { container } = renderSettings(fetch, "editor");

        expect(container.textContent).toBe("");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("shows failures to load the collaborators", async () => {
        renderSettings(vi.fn(async () => json({ detail: "Server unavailable" }, 503)));

        expect((await screen.findByRole("alert")).textContent).toContain("Server unavailable");
    });

    it("reports a refused invitation without claiming success", async () => {
        renderSettings(vi.fn(async (_: string, init?: RequestInit) => (init?.method === "POST" ? json({ detail: "User not found" }, 404) : json([]))));

        fireEvent.change(screen.getByLabelText("Inviter par nom d’utilisateur"), { target: { value: "unknown" } });
        fireEvent.click(screen.getByRole("button", { name: "Inviter" }));

        expect((await screen.findByRole("alert")).textContent).toContain("Ce compte n’existe pas.");
        expect(screen.queryByRole("status")).toBeNull();
    });

    it("removes a collaborator only after confirming in a dialog", async () => {
        let removed = false;
        const fetch = vi.fn(async (_: string, init?: RequestInit) => {
            if (init?.method === "DELETE") {
                removed = true;
                return new Response(null, { status: 204 });
            }
            return json(removed ? [] : [{ user_id: "editor", role: "Editor", user: { username: "producer" } }]);
        });
        renderSettings(fetch);

        fireEvent.click(await screen.findByRole("button", { name: /^Retirer/ }));
        expect(sent(fetch, "DELETE")).toBeUndefined();
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Retirer/ }));

        await waitFor(() => expect(screen.queryByText("producer")).toBeNull());
        expect(sent(fetch, "DELETE")?.[0]).toMatch(/\/collaborators\/editor$/);
    });

    it("saves only what changed in the project details", async () => {
        const fetch = vi.fn(async (_: string, init?: RequestInit) => (init?.method === "PUT" ? json({}) : json([])));
        renderSettings(fetch);
        const save = screen.getByRole("button", { name: "Enregistrer" }) as HTMLButtonElement;

        expect(save.disabled).toBe(true);
        fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Night Bus II" } });
        fireEvent.click(screen.getByRole("radio", { name: "Public" }));
        fireEvent.click(save);

        expect(await screen.findByText("Modifications enregistrées.")).toBeTruthy();
        expect(JSON.parse(sent(fetch, "PUT")?.[1].body as string)).toEqual({ name: "Night Bus II", is_public: true });
    });

    it("deletes the project only once its name is typed, then leaves", async () => {
        push.mockClear();
        const fetch = vi.fn(async (_: string, init?: RequestInit) => (init?.method === "DELETE" ? new Response(null, { status: 204 }) : json([])));
        renderSettings(fetch);

        fireEvent.click(screen.getByRole("button", { name: "Supprimer le projet" }));
        const confirm = screen.getByRole("button", { name: "Supprimer définitivement" }) as HTMLButtonElement;
        expect(confirm.disabled).toBe(true);
        fireEvent.change(screen.getByLabelText("Écris le nom du projet pour confirmer"), { target: { value: "Night Bus" } });
        fireEvent.click(confirm);

        await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/projects"));
        expect(sent(fetch, "DELETE")?.[0]).toMatch(/\/projects\/p1$/);
    });
});
