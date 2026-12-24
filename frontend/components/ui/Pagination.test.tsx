import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./Pagination";

describe("Pagination", () => {
    it("moves to the next page and can't go before the first one", () => {
        const onChange = vi.fn();
        render(<Pagination page={0} hasNext pageCount={6} onChange={onChange} />);

        expect(screen.getByText("Page 1 / 6")).toBeTruthy();
        expect((screen.getByRole("button", { name: "Précédent" }) as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByRole("button", { name: "Suivant" }));
        expect(onChange).toHaveBeenCalledWith(1);
    });

    it("hides itself when everything fits on one page", () => {
        const { container } = render(<Pagination page={0} hasNext={false} onChange={vi.fn()} />);

        expect(container.firstChild).toBeNull();
    });
});
