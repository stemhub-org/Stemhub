import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { StudioActivity } from "./StudioActivity";

vi.mock("@/lib/queries", () => ({
    useProjectsActivity: () =>
        [
            [0, 2, 1],
            [0, 0, 1],
        ].map((counts) => ({
            data: { daily_activity: counts.map((count, index) => ({ date: "2026-12-" + (17 + index), count })) },
        })),
}));

it("shows activity for empty and active days and resets when changing period", () => {
    render(<StudioActivity projects={[]} />);
    fireEvent.pointerEnter(screen.getByRole("button", { name: "Dec 17, 0 versions" }));
    expect(screen.getByRole("tooltip").textContent).toContain("0 versions");
    fireEvent.focus(screen.getByRole("button", { name: "Dec 18, 2 versions · 1 project" }));
    expect(screen.getByRole("tooltip").textContent).toContain("2 versions · 1 project");
    fireEvent.change(screen.getByLabelText("Activity period"), { target: { value: "26 weeks" } });
    expect(screen.queryByRole("tooltip")).toBeNull();
    const last = screen.getByRole("button", { name: "Dec 13 – Dec 19, 4 versions · 2 projects" });
    fireEvent.click(last);
    expect(screen.getByRole("tooltip").textContent).toContain("4 versions · 2 projects");
    fireEvent.keyDown(last, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
});
