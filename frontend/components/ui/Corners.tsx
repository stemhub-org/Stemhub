import { cn } from "@/lib/utils";

const CORNERS = [
    { edge: "top-0 left-0 border-t-[1.5px] border-l-[1.5px]", away: "translate-x-1.5 translate-y-1.5" },
    { edge: "top-0 right-0 border-t-[1.5px] border-r-[1.5px]", away: "-translate-x-1.5 translate-y-1.5" },
    { edge: "bottom-0 left-0 border-b-[1.5px] border-l-[1.5px]", away: "translate-x-1.5 -translate-y-1.5" },
    { edge: "right-0 bottom-0 border-r-[1.5px] border-b-[1.5px]", away: "-translate-x-1.5 -translate-y-1.5" },
];

/**
 * Four corner marks around a selected thing, like a selection in a DAW.
 * Lays itself over its positioned parent; colour them with `className` (border colour).
 * With `reveal`, they stay hidden and close in when the parent `group` is hovered or focused.
 */
export function Corners({ className, reveal = false }: { className?: string; reveal?: boolean }) {
    return (
        <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0", className)}>
            {CORNERS.map(({ edge, away }) => (
                <span
                    key={edge}
                    className={cn(
                        "absolute size-2 border-inherit",
                        edge,
                        reveal && away,
                        reveal && "opacity-0 transition-[opacity,translate] duration-500 ease-snap motion-reduce:transition-none",
                        reveal && "group-hover:translate-0 group-hover:opacity-100 group-focus-visible:translate-0 group-focus-visible:opacity-100"
                    )}
                />
            ))}
        </span>
    );
}
