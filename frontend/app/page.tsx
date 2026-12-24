import type { Metadata } from "next";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Pricing from "./components/Pricing";
import Link from "next/link";
import { ArrowUpRight, ArrowUp, Plus } from "lucide-react";
import { BrandFigure, Wordmark } from "./components/BrandMark";
import { Stage } from "./showcase/Stage";
import { latestAppRelease } from "@/lib/appRelease";
import "@fontsource-variable/geist";

import "./showcase/landing.css";

const title = "StemHub — Gestion de versions pour producteurs";
const description =
    "Enregistre chaque version de tes projets FL Studio, teste tes idées sur des variantes et collabore sans jamais écraser le mix original.";

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: { type: "website", locale: "fr_FR", siteName: "StemHub", url: "/", title, description },
    twitter: { card: "summary_large_image" },
};

const questions = [
    [
        "Comment accéder à la bêta ?",
        "Préinscris-toi avec ton adresse e-mail. Les premiers testeurs seront sélectionnés parmi les inscrits pour l’ouverture prévue au printemps 2027.",
    ],
    [
        "Quels logiciels sont concernés ?",
        "La première bêta se concentre sur FL Studio et l’application de bureau. La prise en charge d’Ableton Live est prévue.",
    ],
    [
        "Comment tester une idée sans toucher au mix original ?",
        "Crée une variante depuis la version de ton choix. Tu peux y travailler séparément, puis proposer tes changements pour le mix original.",
    ],
    [
        "Qui peut accéder à mes projets ?",
        "Pour un projet privé, seuls les collaborateurs que tu invites ont accès au projet. Tu choisis leur rôle. Un projet public est visible dans Explorer.",
    ],
];
export default async function Home() {
    const { status } = await latestAppRelease();

    return (
        <div className="launch" lang="fr" id="top">
            <Navbar />
            <main>
                <Hero hasApp={status !== "none"} />
                <Pricing />
                <section id="faq" className="frame questions">
                    <div>
                        <div className="eyebrow">
                            <span>04</span> FAQ
                        </div>
                        <h2>À savoir.</h2>
                    </div>
                    <div className="answers">
                        {questions.map(([q, a]) => (
                            <details key={q} name="questions">
                                <summary>
                                    {q}
                                    <Plus size={18} />
                                </summary>
                                <p>{a}</p>
                            </details>
                        ))}
                    </div>
                </section>
                <section className="encore">
                    <Stage scene="outro" />
                    <div>
                        <h2>À toi de jouer.</h2>
                        <Link href="/beta" className="join">
                            Rejoindre la bêta <ArrowUpRight size={18} />
                        </Link>
                    </div>
                </section>
            </main>
            <footer className="frame credits">
                <a className="signature" href="#top">
                    <BrandFigure />
                    <Wordmark />
                </a>
                <div>
                    <Link href="/download">L’app StemHub</Link>
                    <Link href="/login">Connexion</Link>
                    <Link href="/register">Créer un compte</Link>
                </div>
                <div>
                    <Link href="/privacy">Confidentialité</Link>
                    <Link href="/terms">Conditions</Link>
                </div>
                <a href="#top" aria-label="Revenir en haut">
                    <ArrowUp size={19} />
                </a>
                <small>© 2026 StemHub</small>
            </footer>
        </div>
    );
}
