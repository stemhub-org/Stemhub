import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { latestAppRelease } from "@/lib/appRelease";
import { Installers, JoinBeta } from "./Installers";

export const metadata: Metadata = {
    title: "Télécharger l’app",
    description: "Télécharge StemHub pour macOS ou Windows : chaque sauvegarde dans FL Studio devient une version.",
    alternates: { canonical: "/download" },
};

/** The desktop app's installers, or the beta's list until the first one is published. */
export default async function DownloadPage() {
    const release = await latestAppRelease();
    // On the running site, a failed refresh keeps the last good page, with its installers.
    if (release.status === "unknown" && process.env.NEXT_PHASE !== "phase-production-build" && process.env.NODE_ENV === "production") {
        throw new Error("Can't refresh the download page: the app's latest release is unknown");
    }

    return (
        <AuthShell title="L’app" accent="StemHub.">
            <p className="text-foreground-muted">Enregistre dans FL Studio comme d’habitude&nbsp;: l’app garde chaque version et la met en ligne.</p>
            {release.status === "published" && <Installers version={release.version} mac={release.mac} windows={release.windows} />}
            {release.status === "none" && (
                <>
                    <p>Bientôt disponible sur macOS et Windows.</p>
                    <JoinBeta />
                </>
            )}
            {release.status === "unknown" && (
                <p role="status">Le téléchargement est indisponible pour le moment. Réessaie dans quelques minutes.</p>
            )}
        </AuthShell>
    );
}
