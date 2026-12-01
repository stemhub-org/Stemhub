import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { TermsGate } from "@/components/TermsGate";

export default function ProjectsLayout({ children }: { children: ReactNode }) {
    return (
        <TermsGate>
            <AppShell>{children}</AppShell>
        </TermsGate>
    );
}
