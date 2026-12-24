import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { ShareButton } from "./ShareButton";

function share(isPublic: boolean, writeText: () => Promise<void>) {
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareButton projectId="p1" isPublic={isPublic} />, { wrapper: ToastProvider });
    fireEvent.click(screen.getByRole("button", { name: "Partager" }));
}

describe("ShareButton", () => {
    afterEach(() => Reflect.deleteProperty(navigator, "clipboard"));

    it("copies the project's link", async () => {
        const writeText = vi.fn(async () => {});
        share(true, writeText);

        expect(await screen.findByText("Lien copié.")).toBeTruthy();
        expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/projects?id=p1`);
    });

    it("says who can open the link of a private project", async () => {
        share(false, async () => {});

        expect(await screen.findByText(/seuls ses collaborateurs peuvent l’ouvrir/)).toBeTruthy();
    });

    it("says what to do when the browser refuses to copy", async () => {
        share(true, async () => {
            throw new Error("denied");
        });

        expect(await screen.findByText(/Copie l’adresse de la page/)).toBeTruthy();
    });
});
