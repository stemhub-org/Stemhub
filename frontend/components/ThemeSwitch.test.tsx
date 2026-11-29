import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ThemeSwitch } from "./ThemeSwitch";

const setTheme = vi.fn();
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark", setTheme }) }));

describe("ThemeSwitch", () => {
    it("shows the current theme as pressed and switches on click", () => {
        render(<ThemeSwitch />);

        expect(screen.getByRole("button", { name: "Ink" }).getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByRole("button", { name: "Paper" }).getAttribute("aria-pressed")).toBe("false");

        fireEvent.click(screen.getByRole("button", { name: "Paper" }));
        expect(setTheme).toHaveBeenCalledWith("light");
    });
});
