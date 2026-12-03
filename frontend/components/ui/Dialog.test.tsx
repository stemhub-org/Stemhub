import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Dialog } from "./Dialog";

function Example() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>
                Open
            </button>
            <Dialog open={open} onClose={() => setOpen(false)} title="New project">
                <input aria-label="Name" />
            </Dialog>
        </>
    );
}

describe("Dialog", () => {
    it("is a named modal dialog", () => {
        render(<Example />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));

        const dialog = screen.getByRole("dialog", { name: "New project" });
        expect(dialog.getAttribute("aria-modal")).toBe("true");
    });

    it("closes with Escape and gives the focus back to the button that opened it", () => {
        render(<Example />);
        const opener = screen.getByRole("button", { name: "Open" });
        opener.focus();
        fireEvent.click(opener);

        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "typing re-renders the parent" } });
        fireEvent.keyDown(window, { key: "Escape" });

        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(opener);
    });
});
