import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudioStage } from "./StudioStage";
import type { Project } from "@/types/project";

const project: Project = {
    id: "studio-1",
    owner_id: "owner",
    name: "Session",
    created_at: "2026-01-01",
    is_public: false,
    category: null,
    description: null,
    tags: null,
    is_deleted: false,
    deleted_at: null,
};

describe("Studio preview", () => {
    it("keeps creation available without inventing a track", () => {
        const create = vi.fn();
        render(<StudioStage onCreate={create}>{null}</StudioStage>);
        expect(screen.queryByRole("button", { name: /Écouter/ })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Nouveau projet" }));
        expect(create).toHaveBeenCalledOnce();
    });

    it("loads audio on demand, then releases it when leaving the dashboard", async () => {
        const fetchMock = vi.fn(async () => new Response("RIFF"));
        vi.stubGlobal("fetch", fetchMock);
        const revoke = vi.fn();
        vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:take"), revokeObjectURL: revoke }));
        vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
        const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
        const { container, unmount } = render(
            <StudioStage preview={project} onCreate={vi.fn()}>
                {null}
            </StudioStage>,
        );
        expect(fetchMock).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Écouter Session" }));
        await waitFor(() => expect(container.querySelector("audio")?.getAttribute("src")).toBe("blob:take"));
        expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/studio-1\/preview$/), expect.anything());
        fireEvent.playing(container.querySelector("audio")!);
        expect(screen.getByRole("button", { name: "Mettre en pause Session" })).toBeTruthy();
        unmount();
        expect(pause).toHaveBeenCalled();
        expect(revoke).toHaveBeenCalledWith("blob:take");
    });

    it("offers another attempt after a failed preview", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response("Offline", { status: 503 })),
        );
        render(
            <StudioStage preview={project} onCreate={vi.fn()}>
                {null}
            </StudioStage>,
        );
        const play = screen.getByRole("button", { name: "Écouter Session" });
        fireEvent.click(play);
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(play.hasAttribute("disabled")).toBe(false);
    });
});
