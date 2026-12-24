import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ToastProvider";
import { saveBlob } from "@/lib/download";
import { SoundsTab } from "./SoundsTab";

vi.mock("@/lib/download", () => ({ saveBlob: vi.fn() }));

const asset = (id: string, path: string) => ({ id: `${id}:0`, path, name: path, file_type: null, size_bytes: 1536 });
const assets = [asset("kick", "Drums/kick.wav"), asset("voice", "Vocals/hook.wav"), asset("notes", "Midi/chords.mid")];

function renderSounds({ files = assets, versionId = "v1", missing = "" }: { files?: unknown[]; versionId?: string | null; missing?: string } = {}) {
    const fetchMock = vi.fn(async (url: string) => {
        if (!url.includes("/blobs/")) return new Response(JSON.stringify(files), { headers: { "Content-Type": "application/json" } });
        return missing && url.endsWith(missing) ? new Response("{}", { status: 404 }) : new Response("RIFF");
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<SoundsTab projectId="p1" versionId={versionId} />, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                <ToastProvider>{children}</ToastProvider>
            </QueryClientProvider>
        ),
    });
    return fetchMock;
}

const savedFiles = () => vi.mocked(saveBlob).mock.calls.map(([, name]) => name);

describe("SoundsTab", () => {
    beforeEach(() => {
        vi.mocked(saveBlob).mockClear();
        vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:sound"), revokeObjectURL: vi.fn() }));
    });

    it("groups the files by kind of sound and filters them", async () => {
        renderSounds();

        expect(await screen.findByRole("heading", { name: "Batterie" })).toBeTruthy();
        expect(screen.getByRole("heading", { name: "Voix" })).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Voix" }));

        expect(screen.queryByRole("heading", { name: "Batterie" })).toBeNull();
        expect(screen.getByText("hook")).toBeTruthy();
    });

    it("only fetches a sound once it is played, and offers no player for MIDI", async () => {
        const fetchMock = renderSounds();
        const play = await screen.findByRole("button", { name: "Écouter kick.wav" });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("button", { name: "Écouter chords.mid" })).toBeNull();

        fireEvent.click(play);

        await waitFor(() => expect(document.querySelector("audio")?.getAttribute("src")).toBe("blob:sound"));
        expect(fetchMock).toHaveBeenLastCalledWith(expect.stringMatching(/\/projects\/p1\/blobs\/kick$/), expect.anything());
    });

    it("downloads one file under its own name", async () => {
        renderSounds();
        fireEvent.click(await screen.findByRole("button", { name: "Télécharger hook.wav" }));
        await waitFor(() => expect(savedFiles()).toEqual(["hook.wav"]));
    });

    it("downloads the files shown, and names the ones it could not get", async () => {
        renderSounds({ missing: "voice" });
        fireEvent.click(await screen.findByRole("button", { name: "Tout télécharger" }));

        expect(await screen.findByText("Impossible de télécharger hook.wav.")).toBeTruthy();
        expect(savedFiles()).toEqual(["kick.wav", "chords.mid"]);
    });

    it("says when there is nothing yet", async () => {
        renderSounds({ versionId: null });
        expect(screen.getByText(/Pas encore de sons/)).toBeTruthy();
    });

    it("says when the version has no sound", async () => {
        renderSounds({ files: [] });
        expect(await screen.findByText("Aucun fichier audio ou MIDI dans cette version.")).toBeTruthy();
    });
});
