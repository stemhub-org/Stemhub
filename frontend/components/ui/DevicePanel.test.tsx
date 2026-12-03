import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DevicePanel } from "./DevicePanel";
import { DeviceScreen } from "./DeviceScreen";

describe("DevicePanel", () => {
    it("is a named group with its label, serial and content", () => {
        render(
            <DevicePanel label="StemHub plugin" serial="SH-01">
                <p>Linked</p>
            </DevicePanel>
        );

        const panel = screen.getByRole("group", { name: "StemHub plugin" });
        expect(panel.textContent).toContain("SH-01");
        expect(panel.textContent).toContain("Linked");
    });
});

describe("DeviceScreen", () => {
    it("stays dark in the light theme and shows its readout", () => {
        const { container } = render(<DeviceScreen status="Linked · FL Studio 21" meta="17:04" />);

        expect(container.firstElementChild?.className).toContain("dark");
        expect(screen.getByText("Linked · FL Studio 21")).toBeTruthy();
        expect(screen.getByText("17:04")).toBeTruthy();
    });
});
