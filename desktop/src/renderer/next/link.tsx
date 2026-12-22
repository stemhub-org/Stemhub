// Stands in for "next/link" in the app (see renderer.config.ts).
import { forwardRef, type AnchorHTMLAttributes } from "react";
import { Link as RouterLink } from "react-router";

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
    href: string;
    replace?: boolean;
    /** Next.js only: ignored. */
    prefetch?: boolean | null;
    /** Next.js only: ignored. */
    scroll?: boolean;
}

const isExternal = (href: string) => /^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith("//");

/**
 * An in-app link through React Router. External URLs and links opening a new
 * window stay plain anchors: the main process sends them to the browser.
 */
const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
    { href, replace, prefetch: _prefetch, scroll: _scroll, target, ...rest },
    ref,
) {
    if (isExternal(href) || target === "_blank" || href.startsWith("#")) {
        return <a ref={ref} {...rest} href={href} target={target} rel={rest.rel ?? (target === "_blank" ? "noreferrer" : undefined)} />;
    }
    return <RouterLink ref={ref} to={href} replace={replace} target={target} {...rest} />;
});

export default Link;
