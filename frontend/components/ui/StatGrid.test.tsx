import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatGrid } from "./StatGrid";

describe("StatGrid", () => {
    it("pairs each label with its figure, unit and hint", () => {
        render(
            <StatGrid
                stats={[
                    { label: "Projects", value: 6, hint: "2 public · 4 private" },
                    { label: "Storage", value: "18.2", unit: "GB" },
                ]}
            />
        );

        const terms = screen.getAllByRole("term").map((term) => term.textContent);
        expect(terms).toEqual(["Projects", "Storage"]);
        expect(screen.getByText("6")).toBeTruthy();
        expect(screen.getByText("2 public · 4 private")).toBeTruthy();
        expect(screen.getByText("GB")).toBeTruthy();
    });

    it("puts each figure in a recessed display in the display variant", () => {
        const { container } = render(<StatGrid variant="display" stats={[{ label: "BPM", value: 128 }]} />);

        const cell = container.querySelector("dl > div");
        expect(cell?.className).toContain("bg-well");
    });

    it("lights the console meter from the level and keeps the name as the term", () => {
        const { container } = render(<StatGrid variant="console" stats={[{ label: "Projects", value: 6, level: 0.5 }]} />);

        expect(screen.getByRole("term").textContent).toBe("Projects");
        expect(container.querySelectorAll(".lime-marker")).toHaveLength(6);
    });
});
