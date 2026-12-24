import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./studio.css";
import "./stage.css";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";
import { SectionHeading } from "@/components/SectionHeading";
import { formatLongDate } from "@/lib/time";

interface Props {
    /** the title's first words, then its last ones in serif italic */
    title: string;
    accent: string;
    /** the version's date, e.g. "2026-11-15" */
    version: string;
    children: ReactNode;
}

/** Layout shared by the Terms of Service and Privacy Policy pages. */
export function LegalPage({ title, accent, version, children }: Props) {
    return (
        <div className="studio min-h-dvh bg-background text-foreground">
            <header className="mast">
                <div className="mast-inner flex! justify-between">
                    <Link href="/" aria-label="StemHub, accueil" className="flex items-center gap-2 text-[15px]">
                        <BrandFigure className="h-6 w-auto" />
                        <Wordmark />
                    </Link>
                    <Link href="/" className="flex items-center gap-2 text-[13px] font-medium">
                        <ArrowLeft size={14} aria-hidden="true" />
                        Retour à StemHub
                    </Link>
                </div>
            </header>
            <main className="mx-auto flex max-w-2xl flex-col gap-5 px-6 py-16">
                <SectionHeading lead={title} accent={accent} />
                <p className="font-mono text-xs text-foreground-muted">
                    Version du <time dateTime={version}>{formatLongDate(version)}</time>
                </p>
                <div className="flex flex-col gap-4 text-base leading-relaxed text-foreground-muted">{children}</div>
            </main>
        </div>
    );
}
