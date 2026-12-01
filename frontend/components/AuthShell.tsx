import type { ReactNode } from "react";
import Link from "next/link";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";

// a still meter under "Ready?": decoration, not data
const METER = [1, 2, 3, 4, 3, 1, 3, 4, 4, 2, 1, 2, 4, 3];

interface AuthShellProps {
    /** first line of the title */
    title: string;
    /** second line, on a tilted Lime tag */
    highlight: string;
    lead: string;
    children: ReactNode;
}

/**
 * Sign-in and sign-up: a studio panel that stays dark, beside the form on Paper.
 * Below a laptop width the panel shrinks to a band above the form.
 */
export function AuthShell({ title, highlight, lead, children }: AuthShellProps) {
    return (
        <div className="grid min-h-screen bg-background text-foreground xl:grid-cols-[9fr_11fr]">
            <aside className="dark flex flex-col gap-10 bg-background p-6 text-foreground sm:p-10 xl:justify-between xl:px-14 xl:py-12">
                <Link href="/" aria-label="StemHub home" className="flex items-center gap-2.5 self-start">
                    <BrandFigure className="h-7 w-auto" />
                    <Wordmark className="text-lg" />
                </Link>

                <div className="flex flex-col gap-4">
                    <p className="caps-label text-foreground-muted">Open stems / Open minds</p>
                    <h1 className="font-display text-title font-extrabold lining-nums uppercase 2xl:text-hero">
                        {/* the space keeps "Welcome back" one phrase for screen readers, the break is only visual */}
                        {title}{" "}
                        <br />
                        <span className="inline-block -rotate-2 bg-primary px-[0.08em] text-primary-foreground">{highlight}</span>
                    </h1>
                    <p className="max-w-md text-lg text-foreground-muted">{lead}</p>
                </div>

                <div aria-hidden="true" className="hidden flex-col gap-3 xl:flex">
                    <p className="caps-label text-accent">Ready?</p>
                    <div className="flex h-8 items-end gap-1">
                        {METER.map((level, step) => (
                            <span key={step} className="w-2 bg-primary" style={{ height: `${level * 25}%`, opacity: step < 10 ? 1 : 0.3 }} />
                        ))}
                    </div>
                </div>
            </aside>

            <main className="flex justify-center px-6 py-10 sm:px-8 xl:items-center">
                <div className="w-full max-w-sm">{children}</div>
            </main>
        </div>
    );
}
