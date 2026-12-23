import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { ProjectAudioPlayer } from "./ProjectAudioPlayer";

const Wrapper = ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider>;
const wav = () => new Response("RIFF", { headers: { "Content-Type": "audio/wav" } });

// Response bodies are strings: Node 20's fetch Response rejects jsdom's Blob.
describe("ProjectAudioPlayer", () => {
    beforeEach(() => {
        vi.stubGlobal("URL", Object.assign(URL, {
            createObjectURL: vi.fn(() => "blob:preview"),
            revokeObjectURL: vi.fn(),
        }));
    });

    it("explains there is no audio yet, with nothing to press", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        render(<ProjectAudioPlayer projectId="p1" projectName="Night Drive" hasPreview={false} />, { wrapper: Wrapper });

        expect(screen.getByText("Pas encore d’audio")).toBeTruthy();
        expect(screen.getByText("Personne n’a encore ajouté d’export de ce morceau.")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("loads the preview and enables Play", async () => {
        const fetchMock = vi.fn(async () => wav());
        vi.stubGlobal("fetch", fetchMock);

        const { container } = render(<ProjectAudioPlayer projectId="p1" projectName="Night Drive" hasPreview />, { wrapper: Wrapper });

        await waitFor(() =>
            expect((screen.getByRole("button", { name: "Lecture" }) as HTMLButtonElement).disabled).toBe(false),
        );
        expect(container.querySelector("audio")?.getAttribute("src")).toBe("blob:preview");
        expect(screen.getByText("Night Drive")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/projects\/p1\/preview$/), expect.anything());
    });

    it("plays and pauses with the space bar", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => wav()));
        const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
        const { container } = render(<ProjectAudioPlayer projectId="p1" projectName="Night Drive" hasPreview />, { wrapper: Wrapper });
        await waitFor(() => expect(container.querySelector("audio")).not.toBeNull());

        fireEvent.keyDown(document.body, { key: " " });

        expect(play).toHaveBeenCalled();
    });

    it("drops the loaded preview when the project loses it", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => wav()));
        const { container, rerender } = render(<ProjectAudioPlayer projectId="p1" projectName="Night Drive" hasPreview />, { wrapper: Wrapper });
        await waitFor(() => expect(container.querySelector("audio")).not.toBeNull());

        rerender(<ProjectAudioPlayer projectId="p1" projectName="Night Drive" hasPreview={false} />);

        expect(container.querySelector("audio")).toBeNull();
        expect(screen.getByText("Pas encore d’audio")).toBeTruthy();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
    });
});
