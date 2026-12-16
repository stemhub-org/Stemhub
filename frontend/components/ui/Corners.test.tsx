import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Corners } from "./Corners";

describe("Corners", () => {
    it("draws four marks that screen readers skip", () => {
        const { container } = render(<Corners className="border-primary" />);
        const frame = container.firstElementChild;

        expect(frame?.getAttribute("aria-hidden")).toBe("true");
        expect(frame?.children).toHaveLength(4);
    });
});
