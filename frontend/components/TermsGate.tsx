"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { useAcceptTerms } from "@/lib/account";
import { errorMessage } from "@/lib/api";
import { useCurrentUser } from "@/lib/queries";
import { useLogout } from "@/lib/useLogout";

/**
 * Shows the signed-in pages only once the current Terms of Service and
 * Privacy Policy are accepted. Users who have not (Google sign-up, accounts
 * from before, a new version) are asked first.
 */
export function TermsGate({ children }: { children: ReactNode }) {
    const { data: user } = useCurrentUser();
    if (user?.terms_accepted === false) return <TermsAcceptance />;
    return <>{children}</>;
}

function TermsAcceptance() {
    const [accepted, setAccepted] = useState(false);
    const acceptTerms = useAcceptTerms();
    const logout = useLogout();

    return (
        <AuthShell title="Avant de" accent="continuer." art="ribbons">
            <div className="flex flex-col gap-6">
                <p className="text-foreground-muted">Pour utiliser StemHub, lis et accepte nos conditions d’utilisation et notre politique de confidentialité.</p>
                <Checkbox
                    checked={accepted}
                    onChange={(event) => setAccepted(event.target.checked)}
                    label={
                        <>
                            J’accepte les{" "}
                            <Link href="/terms" target="_blank" className="auth-link">
                                conditions
                            </Link>{" "}
                            et la{" "}
                            <Link href="/privacy" target="_blank" className="auth-link">
                                politique de confidentialité
                            </Link>
                            .
                        </>
                    }
                />
                {acceptTerms.error && (
                    <p role="alert" className="text-sm text-signal-text">
                        {errorMessage(acceptTerms.error, "Impossible d’enregistrer ton accord. Réessaie.")}
                    </p>
                )}
                <div className="flex flex-col gap-3">
                    <Button size="lg" className="w-full" disabled={!accepted} loading={acceptTerms.isPending} onClick={() => acceptTerms.mutate()}>
                        Continuer
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={logout}>
                        Se déconnecter
                    </Button>
                </div>
            </div>
        </AuthShell>
    );
}
