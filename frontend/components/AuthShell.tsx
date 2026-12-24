import type { ReactNode } from "react";
import Link from "next/link";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./studio.css";
import "./stage.css";
import "./auth.css";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";

interface AuthShellProps {
    /** the title's first words; a hyphen at the end joins them to the accent */
    title: string;
    /** its last words, in the serif italic of the other pages' titles */
    accent: string;
    /** the artwork behind the form */
    art?: "braid" | "ribbons";
    children: ReactNode;
}

/** Sign-in and sign-up pages: artwork over the whole screen, white by day and black at night, the form over it on frosted glass. */
export function AuthShell({ title, accent, art = "braid", children }: AuthShellProps) {
    return (
        <div className="studio auth" data-art={art}>
            <Link href="/" aria-label="StemHub, accueil" className="auth-logo">
                <BrandFigure />
                <Wordmark />
            </Link>
            <main>
                <div className="auth-panel">
                    <h1>
                        {title.endsWith("-") ? title : `${title} `}
                        <em>{accent}</em>
                    </h1>
                    {children}
                </div>
            </main>
        </div>
    );
}

/** "ou", between Google and the email form. */
export function AuthDivider() {
    return (
        <div className="flex items-center gap-3.5" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            <span className="text-xs text-foreground-muted">ou</span>
            <span className="h-px flex-1 bg-line" />
        </div>
    );
}
