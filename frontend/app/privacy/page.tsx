import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { PRIVACY_POLICY_VERSION } from "@/lib/legal";

export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function PrivacyPage() {
    return (
        <LegalPage title="Politique de" accent="confidentialité" version={PRIVACY_POLICY_VERSION}>
            {/* TODO(legal): replace with the Privacy Policy written by the team (GDPR). */}
            <p>
                La politique de confidentialité de StemHub est en cours de rédaction. Cette page expliquera quelles données
                personnelles StemHub collecte, pourquoi, combien de temps elles sont gardées, avec qui elles sont partagées
                et comment exercer tes droits prévus par le RGPD.
            </p>
        </LegalPage>
    );
}
