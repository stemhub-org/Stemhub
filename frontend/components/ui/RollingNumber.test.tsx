import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RollingNumber } from "./RollingNumber";

describe("RollingNumber", () => {
    it("shows the new value and keeps the old one only for the eyes while it rolls away", () => {
        const { rerender, container } = render(<RollingNumber value={12} />);
        expect(container.textContent).toBe("12");

        rerender(<RollingNumber value={13} />);

        expect(screen.getByText("12").getAttribute("aria-hidden")).toBe("true");
        expect(screen.getByText("13").getAttribute("aria-hidden")).toBeNull();
    });
});
