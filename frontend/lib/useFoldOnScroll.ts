"use client";

import { useEffect, useState, type RefObject } from "react";

// below this the page has barely moved: the bar stays open
const FOLD_AFTER = 80;
// a little wiggle of the wheel shouldn't flip the bar
const DEAD_ZONE = 8;

/**
 * True while the reader scrolls down the element, false again as soon as they scroll back up.
 * Never folds for people who asked for reduced motion.
 */
export function useFoldOnScroll(ref: RefObject<HTMLElement | null>): boolean {
    const [folded, setFolded] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        let last = element.scrollTop;
        const onScroll = () => {
            const top = element.scrollTop;
            if (top < FOLD_AFTER) setFolded(false);
            else if (top > last + DEAD_ZONE) setFolded(true);
            else if (top < last - DEAD_ZONE) setFolded(false);
            else return;
            last = top;
        };
        element.addEventListener("scroll", onScroll, { passive: true });
        return () => element.removeEventListener("scroll", onScroll);
    }, [ref]);

    return folded;
}
