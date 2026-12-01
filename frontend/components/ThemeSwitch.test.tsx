import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ThemeSwitch } from "./ThemeSwitch";

const setTheme = vi.fn();
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark", setTheme }) }));

describe("ThemeSwitch", () => {
    it("shows the current theme as pressed and switches on click", () => {
        render(<ThemeSwitch />);

        expect(screen.getByRole("button", { name: "Night" }).getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("false");

        fireEvent.click(screen.getByRole("button", { name: "Day" }));
        expect(setTheme).toHaveBeenCalledWith("light");
    });
});
