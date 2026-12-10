import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { API_URL } from "@/lib/api";
import { BetaSignupForm } from "./BetaSignupForm";

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function fill({ email = "mabe@stemhub.io", consent = true }: { email?: string; consent?: boolean } = {}) {
    render(<BetaSignupForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
    if (consent) fireEvent.click(screen.getByRole("checkbox", { name: /J'accepte d'être contacté/ }));
}

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Rejoindre la bêta" }));

describe("BetaSignupForm", () => {
    it("sends the producer's answers and thanks them", async () => {
        const fetchMock = vi.fn(async () => json({ status: "registered" }, 201));
        vi.stubGlobal("fetch", fetchMock);

        fill({ email: " mabe@stemhub.io " });
        fireEvent.click(screen.getByRole("radio", { name: "Ableton" }));
        fireEvent.click(screen.getByRole("radio", { name: "Pro" }));
        fireEvent.change(screen.getByLabelText(/Comment tu gères tes versions/), { target: { value: "  final_v12.als  " } });
        submit();

        expect((await screen.findByRole("status")).textContent).toContain("Tu es sur la liste de la bêta");
        expect(screen.getByRole("status").textContent).toContain("mabe@stemhub.io");
        expect(fetchMock).toHaveBeenCalledWith(
            `${API_URL}/beta-signups`,
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({ email: "mabe@stemhub.io", daw: "ableton", level: "pro", message: "final_v12.als", accept_privacy: true }),
            }),
        );
    });

    it("sends no message when the note is left blank", async () => {
        const fetchMock = vi.fn(async () => json({ status: "registered" }, 201));
        vi.stubGlobal("fetch", fetchMock);

        fill();
        submit();

        await screen.findByRole("status");
        const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(JSON.parse(init.body as string)).toEqual({
            email: "mabe@stemhub.io",
            daw: "fl_studio",
            level: "hobbyist",
            message: null,
            accept_privacy: true,
        });
    });

    it("asks for a valid email before sending anything", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        fill({ email: "mabe" });
        submit();

        expect(screen.queryByText("Entre une adresse email valide.")).not.toBeNull();
        expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("needs consent to be contacted", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        fill({ consent: false });
        submit();

        expect(screen.queryByText(/Accepte la politique de confidentialité/)).not.toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("shows the backend's refusal and keeps the form", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => json({ detail: "Too many pre-registrations from your network. Try again in 12 minutes." }, 429)));

        fill();
        submit();

        await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Too many pre-registrations"));
        expect((screen.getByRole("button", { name: "Rejoindre la bêta" }) as HTMLButtonElement).disabled).toBe(false);
        expect(screen.queryByRole("status")).toBeNull();
    });
});
