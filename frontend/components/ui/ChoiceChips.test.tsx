import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChoiceChips } from "./ChoiceChips";

const options = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
] as const;

describe("ChoiceChips", () => {
    it("is a group of radio buttons named by its legend", () => {
        render(<ChoiceChips legend="Category" options={options} value="a" onChange={vi.fn()} />);

        expect(screen.getByRole("group", { name: "Category" })).toBeTruthy();
        expect((screen.getByRole("radio", { name: "Alpha" }) as HTMLInputElement).checked).toBe(true);
        expect((screen.getByRole("radio", { name: "Beta" }) as HTMLInputElement).checked).toBe(false);
    });

    it("reports the picked option", () => {
        const onChange = vi.fn();
        render(<ChoiceChips legend="Category" options={options} value="a" onChange={onChange} />);

        fireEvent.click(screen.getByRole("radio", { name: "Beta" }));

        expect(onChange).toHaveBeenCalledWith("b");
    });
});
