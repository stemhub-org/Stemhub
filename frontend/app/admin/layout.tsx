import type { ReactNode } from "react";
import AdminGuard from "@/components/AdminGuard";
import { AppShell } from "@/components/AppShell";
import { TermsGate } from "@/components/TermsGate";

export default function AdminLayout({ children }: { children: ReactNode }) {
    return (
        <AdminGuard>
            <TermsGate>
                <AppShell>
                    <div className="p-6 lg:p-8">{children}</div>
                </AppShell>
            </TermsGate>
        </AdminGuard>
    );
}
