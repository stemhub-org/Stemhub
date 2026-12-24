import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { queryKeys } from "@/lib/queries";
import SettingsPage from "./page";

const push = vi.fn();
// the open tab lives in the URL: a tiny store stands in for it, so clicking the menu re-renders the page
const nav = vi.hoisted(() => {
    let search = "";
    const listeners = new Set<() => void>();
    return {
        get: () => search,
        set: (next: string) => {
            search = next;
            listeners.forEach((listener) => listener());
        },
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
});
vi.mock("next/navigation", async () => {
    const { useSyncExternalStore } = await import("react");
    return {
        useRouter: () => ({ push, replace: (url: string) => nav.set(url.split("?")[1] ?? "") }),
        usePathname: () => "/dashboard/settings",
        useSearchParams: () => new URLSearchParams(useSyncExternalStore(nav.subscribe, nav.get)),
    };
});
beforeEach(() => nav.set(""));
const saveBlob = vi.fn();
vi.mock("@/lib/download", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/download")>()),
    saveBlob: (...args: unknown[]) => saveBlob(...args),
}));

const user = {
    id: "u1",
    email: "jb@stemhub.fr",
    username: "jb",
    avatar_url: null,
    bio: "Beats at night",
    location: "Paris, France",
    website: "https://jb.example",
    genres: [],
    created_at: "2026-01-01T00:00:00Z",
    is_active: true,
    is_admin: false,
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
    return { client, ...render(<SettingsPage />, { wrapper: Wrapper }) };
}

describe("SettingsPage", () => {
    it("shows the error with a retry instead of sending the user to /login", async () => {
        let calls = 0;
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => {
                calls += 1;
                return calls === 1 ? json({ detail: "Database unavailable" }, 503) : json(user);
            }),
        );

        renderPage();

        expect((await screen.findByRole("alert")).textContent).toContain("Database unavailable");
        expect(push).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

        expect(((await screen.findByLabelText("Nom d’utilisateur")) as HTMLInputElement).value).toBe("jb");
    });

    it("fills the profile form with the signed-in user", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json(user)));

        renderPage();

        expect(((await screen.findByLabelText("Nom d’utilisateur")) as HTMLInputElement).value).toBe("jb");
        expect((screen.getByLabelText("Lieu") as HTMLInputElement).value).toBe("Paris, France");
        expect((screen.getByLabelText("Site web") as HTMLInputElement).value).toBe("https://jb.example");
        expect((screen.getByLabelText("Bio") as HTMLTextAreaElement).value).toBe("Beats at night");
    });

    it("labels every account field", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json(user)));

        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Compte" }));

        expect(((await screen.findByLabelText("Adresse email")) as HTMLInputElement).value).toBe("jb@stemhub.fr");
        expect(screen.getByLabelText("Mot de passe actuel")).toBeTruthy();
        expect(screen.getByLabelText("Nouveau mot de passe")).toBeTruthy();
        expect(screen.getByLabelText("Confirmer le nouveau mot de passe")).toBeTruthy();
    });

    it("can show the current password, and the new one with its confirmation", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json(user)));

        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Compte" }));
        const type = (label: string) => screen.getByLabelText(label).getAttribute("type");
        await screen.findByLabelText("Mot de passe actuel");
        const [showCurrent, showNew] = screen.getAllByRole("button", { name: "Afficher le mot de passe" });

        fireEvent.click(showCurrent);
        expect([type("Mot de passe actuel"), type("Nouveau mot de passe"), type("Confirmer le nouveau mot de passe")]).toEqual(["text", "password", "password"]);

        fireEvent.click(showNew);
        expect([type("Nouveau mot de passe"), type("Confirmer le nouveau mot de passe")]).toEqual(["text", "text"]);
    });
});

describe("SettingsPage profile tab", () => {
    it("saves the profile and confirms it", async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
            init?.method === "PUT" ? json({ ...user, bio: "New bio" }) : json(user),
        );
        vi.stubGlobal("fetch", fetchMock);
        const { client } = renderPage();

        fireEvent.change(await screen.findByLabelText("Bio"), { target: { value: "New bio" } });
        fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

        expect(await screen.findByText("Modifications enregistrées.")).toBeTruthy();
        const [, init] = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")!;
        expect(JSON.parse(String(init?.body))).toEqual({
            username: "jb",
            avatar_url: "",
            bio: "New bio",
            location: "Paris, France",
            website: "https://jb.example",
            genres: [],
        });
        await waitFor(() => expect(client.getQueryData(queryKeys.currentUser)).toMatchObject({ bio: "New bio" }));
    });

    it("clears a field for real: an emptied bio is sent as an empty text, not dropped", async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "PUT" ? json({ ...user, bio: "" }) : json(user)));
        vi.stubGlobal("fetch", fetchMock);
        renderPage();

        fireEvent.change(await screen.findByLabelText("Bio"), { target: { value: "" } });
        fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

        await screen.findByText("Modifications enregistrées.");
        const [, init] = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")!;
        expect(JSON.parse(String(init?.body)).bio).toBe("");
    });

    it("adds the country to a bare city when saving", async () => {
        const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
            if (String(url).startsWith("https://nominatim.openstreetmap.org/")) {
                return json([{ place_id: 7, display_name: "Lyon, Auvergne-Rhône-Alpes, France", address: { city: "Lyon", country: "France" } }]);
            }
            return init?.method === "PUT" ? json(user) : json(user);
        });
        vi.stubGlobal("fetch", fetchMock);
        renderPage();

        fireEvent.change(await screen.findByLabelText("Lieu"), { target: { value: "Lyon" } });
        fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

        await screen.findByText("Modifications enregistrées.");
        const [, init] = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")!;
        expect(JSON.parse(String(init?.body)).location).toBe("Lyon, France");
    });

    it("picks production styles and saves them with the profile", async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
            init?.method === "PUT" ? json({ ...user, genres: ["deep-house"] }) : json(user),
        );
        vi.stubGlobal("fetch", fetchMock);
        renderPage();

        fireEvent.click(await screen.findByRole("button", { name: "Choisir tes styles" }));
        fireEvent.change(screen.getByPlaceholderText("Trouver un style"), { target: { value: "deep" } });
        fireEvent.click(screen.getByRole("button", { name: "deep house" }));
        fireEvent.click(screen.getByRole("button", { name: /^Terminé · 1/ }));
        fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

        await screen.findByText("Modifications enregistrées.");
        const [, init] = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")!;
        expect(JSON.parse(String(init?.body)).genres).toEqual(["deep-house"]);
    });

    it("suggests places while typing and fills the location with the chosen one", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string | URL) =>
                String(url).startsWith("https://nominatim.openstreetmap.org/")
                    ? json([{ place_id: 7, display_name: "Paris, Île-de-France, France" }])
                    : json(user),
            ),
        );
        renderPage();

        fireEvent.change(await screen.findByLabelText("Lieu"), { target: { value: "Pari" } });
        fireEvent.click(await screen.findByRole("button", { name: "Paris, France" }, { timeout: 2000 }));

        expect((screen.getByLabelText("Lieu") as HTMLInputElement).value).toBe("Paris, France");
    });

    it("shows the backend's message when the save fails", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (_url: string, init?: RequestInit) =>
                init?.method === "PUT" ? json({ detail: "Username already taken" }, 400) : json(user),
            ),
        );
        renderPage();

        fireEvent.click(await screen.findByRole("button", { name: "Enregistrer" }));

        expect(await screen.findByText("Ce nom d’utilisateur est déjà pris.")).toBeTruthy();
    });
});

describe("SettingsPage account tab", () => {
    async function openAccountTab() {
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Compte" }));
    }

    it("changes the email and confirms it", async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
            init?.method === "PUT" ? json({ ...user, email: "new@stemhub.fr" }) : json(user),
        );
        vi.stubGlobal("fetch", fetchMock);
        await openAccountTab();

        fireEvent.change(await screen.findByLabelText("Adresse email"), { target: { value: "new@stemhub.fr" } });
        fireEvent.click(screen.getByRole("button", { name: "Changer d’email" }));

        expect(await screen.findByText("Email modifié.")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringMatching(/\/auth\/me\/email$/),
            expect.objectContaining({ method: "PUT", body: JSON.stringify({ new_email: "new@stemhub.fr" }) }),
        );
    });

    it("shows the backend's message when the email change fails", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (_url: string, init?: RequestInit) =>
                init?.method === "PUT" ? json({ detail: "Email already in use" }, 400) : json(user),
            ),
        );
        await openAccountTab();

        fireEvent.change(await screen.findByLabelText("Adresse email"), { target: { value: "taken@stemhub.fr" } });
        fireEvent.click(screen.getByRole("button", { name: "Changer d’email" }));

        expect(await screen.findByText("Email already in use")).toBeTruthy();
    });

    function fillPasswords(current: string, next: string, confirm: string) {
        fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: current } });
        fireEvent.change(screen.getByLabelText("Nouveau mot de passe"), { target: { value: next } });
        fireEvent.change(screen.getByLabelText("Confirmer le nouveau mot de passe"), { target: { value: confirm } });
        fireEvent.click(screen.getByRole("button", { name: "Changer le mot de passe" }));
    }

    it("refuses mismatched new passwords without calling the API", async () => {
        const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => json(user));
        vi.stubGlobal("fetch", fetchMock);
        await openAccountTab();
        await screen.findByLabelText("Mot de passe actuel");

        fillPasswords("old-secret", "new-secret", "typo-secret");

        expect((await screen.findByRole("alert")).textContent).toBe("Les deux nouveaux mots de passe sont différents.");
        expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/auth/me/password"))).toBe(false);
    });

    it("changes the password and clears the fields", async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
            init?.method === "PUT" ? json({ message: "ok" }) : json(user),
        );
        vi.stubGlobal("fetch", fetchMock);
        await openAccountTab();
        await screen.findByLabelText("Mot de passe actuel");

        fillPasswords("old-secret", "new-secret", "new-secret");

        expect((await screen.findByRole("status")).textContent).toBe("Mot de passe modifié.");
        expect((screen.getByLabelText("Mot de passe actuel") as HTMLInputElement).value).toBe("");
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringMatching(/\/auth\/me\/password$/),
            expect.objectContaining({
                method: "PUT",
                body: JSON.stringify({ current_password: "old-secret", new_password: "new-secret" }),
            }),
        );
    });

    it("shows the backend's message for a wrong current password", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (_url: string, init?: RequestInit) =>
                init?.method === "PUT" ? json({ detail: "Current password is incorrect" }, 400) : json(user),
            ),
        );
        await openAccountTab();
        await screen.findByLabelText("Mot de passe actuel");

        fillPasswords("wrong", "new-secret", "new-secret");

        expect((await screen.findByRole("alert")).textContent).toBe("Current password is incorrect");
    });
});

describe("SettingsPage account deletion", () => {
    beforeEach(() => push.mockReset());

    async function openDeletion() {
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Compte" }));
        fireEvent.click(await screen.findByRole("button", { name: "Supprimer mon compte" }));
    }

    const confirmButton = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Supprimer mon compte" }) as HTMLButtonElement;

    it("only deletes once the username is typed, then signs out with the date", async () => {
        const fetchMock = vi.fn(async (url: string) => {
            if (url.endsWith("/auth/me/delete")) return json({ erased_at: "2026-12-15T14:00:00Z" });
            if (url.endsWith("/auth/logout")) return new Response(null, { status: 204 });
            return json(user);
        });
        vi.stubGlobal("fetch", fetchMock);
        await openDeletion();

        const deleteButton = confirmButton();
        expect(deleteButton.disabled).toBe(true);
        fireEvent.change(screen.getByLabelText(/Écris ton nom d’utilisateur/), { target: { value: user.username } });
        fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Mot de passe"), { target: { value: "secret123" } });
        expect(deleteButton.disabled).toBe(false);
        fireEvent.click(deleteButton);

        expect(await screen.findByText("Ton compte sera supprimé le 15 décembre 2026. Reconnecte-toi avant pour annuler.")).toBeTruthy();
        await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringContaining("/auth/me/delete"),
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({ confirm_username: user.username, password: "secret123" }),
            }),
        );
    });

    it("shows why the deletion was refused and stays signed in", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) =>
            url.endsWith("/auth/me/delete") ? json({ detail: "Incorrect password" }, 400) : json(user),
        ));
        await openDeletion();

        fireEvent.change(screen.getByLabelText(/Écris ton nom d’utilisateur/), { target: { value: user.username } });
        fireEvent.click(confirmButton());

        expect((await screen.findByRole("alert")).textContent).toBe("Mot de passe incorrect.");
        expect(push).not.toHaveBeenCalled();
    });

    it("can be cancelled", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json(user)));
        await openDeletion();

        fireEvent.click(screen.getByRole("button", { name: "Annuler" }));

        expect(screen.queryByRole("dialog")).toBeNull();
        expect(screen.getByRole("button", { name: "Supprimer mon compte" })).toBeTruthy();
    });
});

describe("SettingsPage data export", () => {
    beforeEach(() => saveBlob.mockReset());

    it("downloads the export under the server's filename", async () => {
        const fetchMock = vi.fn(async (url: string) =>
            url.endsWith("/auth/me/export")
                ? new Response(JSON.stringify({ account: { username: "jb" } }), {
                      headers: {
                          "Content-Type": "application/json",
                          "Content-Disposition": 'attachment; filename="stemhub-data-jb-2026-11-15.json"',
                      },
                  })
                : json(user),
        );
        vi.stubGlobal("fetch", fetchMock);
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Compte" }));

        fireEvent.click(await screen.findByRole("button", { name: "Télécharger mes données" }));

        await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
        const [blob, filename] = saveBlob.mock.calls[0];
        expect(filename).toBe("stemhub-data-jb-2026-11-15.json");
        expect(JSON.parse(await (blob as Blob).text())).toEqual({ account: { username: "jb" } });
    });

    it("explains a refused export", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) =>
            url.endsWith("/auth/me/export")
                ? json({ detail: "Too many data exports. Try again in 40 minutes." }, 429)
                : json(user),
        ));
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Compte" }));

        fireEvent.click(await screen.findByRole("button", { name: "Télécharger mes données" }));

        expect(await screen.findByText(/Réessaie dans 40\smin/)).toBeTruthy();
        expect(saveBlob).not.toHaveBeenCalled();
    });
});


describe("SettingsPage placeholders", () => {
    async function openTab(name: string, profile: object = user) {
        vi.stubGlobal("fetch", vi.fn(async () => json(profile)));
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name }));
    }

    it("shows Google as linked when the backend says so", async () => {
        await openTab("Intégrations", { ...user, linked_providers: ["google"] });

        expect(await screen.findByText("Lié")).toBeTruthy();
        expect(screen.queryByText("Non lié")).toBeNull();
        expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();
    });

    it("shows Google as not linked otherwise", async () => {
        // An older backend omits linked_providers: treated as not linked.
        await openTab("Intégrations");

        expect(await screen.findByText("Non lié")).toBeTruthy();
        expect(screen.queryByText("Connected")).toBeNull();
    });

    it("leads to the desktop app instead of inventing an install", async () => {
        await openTab("Intégrations");

        expect((await screen.findByRole("link", { name: /Obtenir l’app/ })).getAttribute("href")).toBe("/download");
        for (const fake of [/v1\.2\.4/, /^Actifs$/, /Not installed/]) {
            expect(screen.queryByText(fake)).toBeNull();
        }
        expect(screen.queryByRole("button", { name: "Configure" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Install" })).toBeNull();
    });

    it("says storage is free during the beta, with no plan or price", async () => {
        stubRoutes({ "/auth/me/storage": { total_bytes: 0, projects: [] } });
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Stockage" }));

        expect(await screen.findByText(/Le stockage est gratuit pendant la bêta/)).toBeTruthy();
        for (const fake of [/\$9\.99/, /PRO PLAN/, /100 GB/, /billing date/]) {
            expect(screen.queryByText(fake)).toBeNull();
        }
        expect(screen.queryByRole("button", { name: "Manage Plan" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Upgrade to Studio Plan" })).toBeNull();
    });

    it("marks notifications as coming soon and saves nothing", async () => {
        await openTab("Notifications");

        expect(await screen.findByText("Bientôt")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Save Preferences" })).toBeNull();
        expect(screen.queryByText("New Pull Requests")).toBeNull();
    });
});

function stubRoutes(routes: Record<string, unknown>) {
    // /auth/me answers with the user; other paths with their own body.
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
            const path = new URL(String(input)).pathname;
            if (path in routes) {
                const body = routes[path];
                return body instanceof Response ? body : json(body);
            }
            return json(user);
        }),
    );
}

describe("SettingsPage storage", () => {
    async function openStorage() {
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Stockage" }));
    }

    it("lists the space each project takes, and the total", async () => {
        stubRoutes({
            "/auth/me/storage": {
                total_bytes: 2.5 * 1024 ** 3,
                projects: [
                    { id: "p1", name: "Night Drive", size_bytes: 2 * 1024 ** 3, file_count: 212 },
                    { id: "p2", name: "Lo-fi sketches", size_bytes: 512 * 1024 ** 2, file_count: 1 },
                ],
            },
        });
        await openStorage();

        expect(await screen.findByText(/^2,5\sGo$/)).toBeTruthy();
        expect(screen.getByText("Night Drive")).toBeTruthy();
        expect(screen.getByText(/^2\sGo$/)).toBeTruthy();
        expect(screen.getByText("212 fichiers")).toBeTruthy();
        expect(screen.getByText("Lo-fi sketches")).toBeTruthy();
        expect(screen.getByText(/^512\sMo$/)).toBeTruthy();
        expect(screen.getByText("1 fichier")).toBeTruthy();
        expect(screen.getByText(/Le stockage est gratuit pendant la bêta/)).toBeTruthy();
    });

    it("says so when the user has no project", async () => {
        stubRoutes({ "/auth/me/storage": { total_bytes: 0, projects: [] } });
        await openStorage();

        expect(await screen.findByText("Pas encore de projet.")).toBeTruthy();
    });

    it("shows the error with a retry", async () => {
        stubRoutes({ "/auth/me/storage": json({ detail: "Database unavailable" }, 503) });
        await openStorage();

        expect((await screen.findByRole("alert")).textContent).toContain("Database unavailable");
        expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
    });
});
