import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WeekRecap } from "./WeekRecap";

describe("WeekRecap", () => {
    it("shows the week's numbers, in the singular when there is one", () => {
        render(<WeekRecap recap={{ versions: 12, projects: 3, accepted: 1, branches: 0 }} weekStart={new Date("2026-12-07T00:00:00")} />);

        expect(screen.getByText("versions saved").previousSibling?.textContent).toBe("12");
        expect(screen.getByText("proposal accepted")).toBeTruthy();
        expect(screen.getByText("new variations")).toBeTruthy();
        expect(screen.getByText("Dec 7 – Dec 13")).toBeTruthy();
    });

    it("waits for the numbers without showing zeros", () => {
        render(<WeekRecap recap={undefined} weekStart={new Date("2026-12-07T00:00:00")} />);

        expect(screen.queryByText("0")).toBeNull();
        expect(screen.getAllByLabelText("Loading")).toHaveLength(4);
    });
});
