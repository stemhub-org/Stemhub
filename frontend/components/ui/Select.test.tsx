import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Select } from "./Select";

const options = [
    { value: "viewer", label: "Viewer", hint: "Listens and downloads" },
    { value: "editor", label: "Editor", hint: "Saves versions" },
    { value: "admin", label: "Admin" },
] as const;

describe("Select", () => {
    it("shows the picked option and opens its list on click", () => {
        render(<Select label="Role" options={options} value="viewer" onChange={vi.fn()} />);
        const select = screen.getByRole("combobox", { name: "Role" });

        expect(select.textContent).toBe("Viewer");
        fireEvent.click(select);

        expect(screen.getByRole("listbox", { name: "Role" })).toBeTruthy();
        expect(screen.getByRole("option", { name: /Viewer/ }).getAttribute("aria-selected")).toBe("true");
    });

    it("picks with the arrow keys and Enter, like a native select", () => {
        const onChange = vi.fn();
        render(<Select label="Role" options={options} value="viewer" onChange={onChange} />);
        const select = screen.getByRole("combobox", { name: "Role" });

        fireEvent.keyDown(select, { key: "ArrowDown" });
        fireEvent.keyDown(select, { key: "ArrowDown" });
        fireEvent.keyDown(select, { key: "Enter" });

        expect(onChange).toHaveBeenCalledWith("editor");
        expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("closes on Escape without picking", () => {
        const onChange = vi.fn();
        render(<Select label="Role" options={options} value="" onChange={onChange} placeholder="Pick a role" />);
        const select = screen.getByRole("combobox", { name: "Role" });

        expect(select.textContent).toBe("Pick a role");
        fireEvent.click(select);
        fireEvent.keyDown(select, { key: "Escape" });

        expect(screen.queryByRole("listbox")).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it("closes only its list on Escape inside a dialog", () => {
        const onWindowEscape = vi.fn();
        window.addEventListener("keydown", onWindowEscape);
        render(<Select label="Role" options={options} value="viewer" onChange={vi.fn()} />);
        const select = screen.getByRole("combobox", { name: "Role" });

        fireEvent.click(select);
        fireEvent.keyDown(select, { key: "Escape" });

        expect(onWindowEscape).not.toHaveBeenCalled();
        window.removeEventListener("keydown", onWindowEscape);
    });
});
