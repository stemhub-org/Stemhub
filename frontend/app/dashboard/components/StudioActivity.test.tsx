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
    fireEvent.pointerEnter(screen.getByRole("button", { name: /^17 déc\.?, 0 version$/ }));
    expect(screen.getByRole("tooltip").textContent).toContain("0 version");
    fireEvent.focus(screen.getByRole("button", { name: /^18 déc\.?, 2 versions · 1 projet$/ }));
    expect(screen.getByRole("tooltip").textContent).toContain("2 versions · 1 projet");
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "26 semaines" } });
    expect(screen.queryByRole("tooltip")).toBeNull();
    const last = screen.getByRole("button", { name: /^13 déc\.? – 19 déc\.?, 4 versions · 2 projets$/ });
    fireEvent.click(last);
    expect(screen.getByRole("tooltip").textContent).toContain("4 versions · 2 projets");
    fireEvent.keyDown(last, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
});
