import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";

describe("Checkbox", () => {
    it("is a real checkbox named by its label", () => {
        const onChange = vi.fn();
        render(<Checkbox label="Remember me for 30 days" onChange={onChange} />);

        const box = screen.getByLabelText("Remember me for 30 days") as HTMLInputElement;
        fireEvent.click(box);

        expect(box.checked).toBe(true);
        expect(onChange).toHaveBeenCalled();
    });
});
