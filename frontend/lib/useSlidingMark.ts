import { useLayoutEffect, useRef, useState, type RefObject } from "react";

export type SlidingMark = { left: number; top: number; width: number; height: number; animate: boolean };

function measure(container: HTMLElement, selector: string, animate: boolean): SlidingMark | null {
    const target = container.querySelector<HTMLElement>(selector);
    if (!target) return null;
    return { left: target.offsetLeft, top: target.offsetTop, width: target.offsetWidth, height: target.offsetHeight, animate };
}

/**
 * Where to draw a mark over the selected item of a row (tabs, pages), so it can slide from one
 * item to the next. `selector` finds the selected item inside `containerRef`, which must be
 * positioned. The first placement and resizes don't slide; a new selection (`selected`) does.
 */
export function useSlidingMark(containerRef: RefObject<HTMLElement | null>, selector: string, selected: unknown): SlidingMark | null {
    const [mark, setMark] = useState<SlidingMark | null>(null);
    const placedRef = useRef(false);

    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        setMark(measure(container, selector, placedRef.current));
        placedRef.current = true;
    }, [containerRef, selector, selected]);

    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container || typeof ResizeObserver === "undefined") return;
        // the observer reports once as it starts: that would cancel the first slide
        let first = true;
        const observer = new ResizeObserver(() => {
            if (first) return void (first = false);
            setMark(measure(container, selector, false));
        });
        observer.observe(container);
        return () => observer.disconnect();
    }, [containerRef, selector]);

    return mark;
}
