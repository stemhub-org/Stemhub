import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DirectionLink } from "./DirectionLink";

describe("DirectionLink", () => {
    it("is named by its words alone, whichever way the arrow points", () => {
        render(
            <>
                <DirectionLink href="/dashboard/projects">All projects</DirectionLink>
                <DirectionLink href="/back" back>
                    All proposals
                </DirectionLink>
            </>
        );

        expect(screen.getByRole("link", { name: "All projects" }).getAttribute("href")).toBe("/dashboard/projects");
        expect(screen.getByRole("link", { name: "All proposals" }).getAttribute("href")).toBe("/back");
    });
});
