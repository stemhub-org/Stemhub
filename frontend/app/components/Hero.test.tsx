import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Hero from "./Hero";
import { createMix } from "../showcase/music";

vi.mock("../showcase/music", () => ({
    createMix: vi.fn(() => ({
        play: vi.fn(),
        pause: vi.fn(),
        close: vi.fn(),
        setVersion: vi.fn(),
        beat: () => 0,
    })),
}));

it("keeps audio versions and production tools usable without WebGL", async () => {
    const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    try {
        const { unmount } = render(<Hero />);
        expect(createMix).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Écouter Afterglow" }));
        await screen.findByRole("button", { name: "Mettre en pause" });
        const mix = vi.mocked(createMix).mock.results[0].value;
        expect(mix.setVersion).toHaveBeenCalledWith(2);
        fireEvent.click(screen.getByRole("button", { name: /Premiers accords/ }));
        expect(mix.setVersion).toHaveBeenLastCalledWith(0);
        expect(createMix).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole("button", { name: "Mettre en pause" }));
        await screen.findByRole("button", { name: "Écouter Afterglow" });
        expect(mix.pause).toHaveBeenCalled();
        const mixer = screen.getByRole("button", { name: "Mixeur" });
        fireEvent.click(mixer);
        expect(mixer.getAttribute("aria-expanded")).toBe("true");
        unmount();
        expect(mix.close).toHaveBeenCalled();
    } finally {
        context.mockRestore();
    }
});

it("offers the app once there is one to download", () => {
    const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    try {
        const { rerender } = render(<Hero />);
        expect(screen.queryByRole("link", { name: /Télécharger l’app/ })).toBeNull();

        rerender(<Hero hasApp />);
        expect(screen.getByRole("link", { name: /Télécharger l’app/ }).getAttribute("href")).toBe("/download");
    } finally {
        context.mockRestore();
    }
});
