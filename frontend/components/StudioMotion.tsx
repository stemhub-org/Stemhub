"use client";
import { motion, useReducedMotion } from "framer-motion";

/** The same physical response for the selection in a tab bar, toolbar or list. */
export function Selection({ group, line = false }: { group: string; line?: boolean }) {
    const reduce = useReducedMotion();
    return (
        <motion.span
            aria-hidden="true"
            className={line ? "moving-line" : "moving-surface"}
            layoutId={"studio-" + group}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 490, damping: 39, mass: 0.85 }}
        />
    );
}
