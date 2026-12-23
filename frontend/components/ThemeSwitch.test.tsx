import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ThemeSwitch } from "./ThemeSwitch";

const theme = vi.hoisted(() => ({ resolvedTheme: "dark", setTheme: vi.fn() }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));

describe("ThemeSwitch", () => {
    it.each([
        ["dark", "light"],
        ["light", "dark"],
    ])("reflects %s and switches to %s", (from, to) => {
        theme.resolvedTheme = from;
        render(<ThemeSwitch />);
        const control = screen.getByRole("switch", { name: "Mode sombre" });
        expect(control.getAttribute("aria-checked")).toBe(String(from === "dark"));
        fireEvent.click(control);
        expect(theme.setTheme).toHaveBeenCalledWith(to);
    });
});
