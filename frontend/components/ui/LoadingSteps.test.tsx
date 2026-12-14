import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingSteps } from "./LoadingSteps";

describe("LoadingSteps", () => {
    it("tells screen readers what is loading", () => {
        render(<LoadingSteps label="Loading versions" />);

        expect(screen.getByRole("status").textContent).toBe("Loading versions");
    });
});
