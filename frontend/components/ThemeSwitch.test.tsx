import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeSwitch } from "./ThemeSwitch";

const setTheme = vi.fn();
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark", setTheme }) }));

describe("ThemeSwitch", () => {
    beforeEach(() => setTheme.mockClear());

    it("shows the current theme as pressed and switches on click", () => {
        render(<ThemeSwitch />);

        expect(screen.getByRole("button", { name: "Night" }).getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("false");

        fireEvent.click(screen.getByRole("button", { name: "Day" }));
        expect(setTheme).toHaveBeenCalledWith("light");
    });

    it("moves the knob with the arrow keys and only switches once let go at the other end", () => {
        render(<ThemeSwitch />);
        const knob = screen.getByRole("slider", { name: "Theme fader" });

        fireEvent.keyDown(knob, { key: "ArrowRight" });
        fireEvent.keyUp(knob, { key: "ArrowRight" });
        expect(knob.getAttribute("aria-valuenow")).toBe("0.25");
        expect(setTheme).not.toHaveBeenCalled();

        fireEvent.keyDown(knob, { key: "ArrowRight" });
        fireEvent.keyDown(knob, { key: "ArrowRight" });
        fireEvent.keyDown(knob, { key: "ArrowRight" });
        expect(setTheme).not.toHaveBeenCalled();
        fireEvent.keyUp(knob, { key: "ArrowRight" });
        expect(setTheme).toHaveBeenCalledWith("light");
    });

    it("keeps only the two ends when compact", () => {
        render(<ThemeSwitch compact />);
        expect(screen.queryByRole("slider")).toBeNull();
        expect(screen.getByRole("button", { name: "Day" })).toBeTruthy();
    });
});
