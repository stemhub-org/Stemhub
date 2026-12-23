import { useRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFoldOnScroll } from "./useFoldOnScroll";

function Page() {
    const ref = useRef<HTMLDivElement>(null);
    const folded = useFoldOnScroll(ref);
    return (
        <div ref={ref} data-testid="page">
            {folded ? "folded" : "open"}
        </div>
    );
}

function scrollTo(element: HTMLElement, top: number) {
    act(() => {
        element.scrollTop = top;
        fireEvent.scroll(element);
    });
}

describe("useFoldOnScroll", () => {
    it("folds while scrolling down and opens again on the way up", () => {
        render(<Page />);
        const page = screen.getByTestId("page");

        scrollTo(page, 40);
        expect(page.textContent).toBe("open");
        scrollTo(page, 300);
        expect(page.textContent).toBe("folded");
        scrollTo(page, 296);
        expect(page.textContent).toBe("folded");
        scrollTo(page, 200);
        expect(page.textContent).toBe("open");
    });
});
