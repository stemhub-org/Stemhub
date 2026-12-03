import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { TermsGate } from "@/components/TermsGate";

export default function DashboardLayout({ children }: { children: ReactNode }) {
    return (
        <TermsGate>
            <AppShell>
                <div className="p-6 lg:p-8">{children}</div>
            </AppShell>
        </TermsGate>
    );
}
