import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { BetaSignupForm } from "./BetaSignupForm";

export const metadata: Metadata = {
    title: "Pré-inscription à la bêta",
    description: "Teste StemHub avant tout le monde : chaque version de tes projets FL Studio, sauvegardée, avec l'app desktop.",
};

/** Pre-registration: producers ask to test StemHub, the team picks its beta testers among them. */
export default function BetaPage() {
    return (
        <AuthShell
            title="Teste avant"
            highlight="tout le monde"
            lead="La bêta de StemHub ouvre au printemps 2027 avec l'app desktop. Laisse ton email, on choisit les premiers testeurs parmi les pré-inscrits."
        >
            <BetaSignupForm />
        </AuthShell>
    );
}
