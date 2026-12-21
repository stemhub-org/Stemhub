// StemHub, proposition 74. Original Bézier coordinates from the vector artwork.
export const MARK =
    "M964 137C922 190 884 207 781 253C712 282 650 325 613 325C558 322 586 243 653 205C719 169 791 198 858 187C904 180 932 165 964 137ZM574 441C629 389 693 364 769 327C822 303 871 281 910 281C976 281 957 343 904 380C844 425 799 418 735 409C670 402 625 410 574 441Z";
export const MARK_BOX = "574 137 390 304";
export const TILE_BOX = "487 7 564 564";
export function BrandFigure({ className, title }: { className?: string; title?: string }) {
    return (
        <svg
            viewBox={MARK_BOX}
            fill="currentColor"
            className={className}
            role={title ? "img" : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
        >
            <path d={MARK} />
        </svg>
    );
}
export function Wordmark({ className = "" }: { className?: string }) {
    return (
        <span
            className={className}
            style={{
                fontFamily: '"Geist Variable",var(--font-jakarta),sans-serif',
                fontWeight: 850,
                letterSpacing: ".12em",
                textTransform: "uppercase",
            }}
        >
            StemHub
        </span>
    );
}
