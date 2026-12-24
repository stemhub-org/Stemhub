import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { TERMS_VERSION } from "@/lib/legal";

export const metadata: Metadata = { title: "Conditions d’utilisation" };

export default function TermsPage() {
    return (
        <LegalPage title="Conditions" accent="d’utilisation" version={TERMS_VERSION}>
            {/* TODO(legal): replace with the Terms of Service written by the team. */}
            <p>
                Les conditions d’utilisation de StemHub sont en cours de rédaction. Cette page contiendra les règles
                d’utilisation de StemHub&nbsp;: les comptes, la musique que tu envoies et partages, et les responsabilités
                de StemHub et de ses utilisateurs.
            </p>
        </LegalPage>
    );
}
