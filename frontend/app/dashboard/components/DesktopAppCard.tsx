import { DirectionLink } from "@/components/ui/DirectionLink";
import { IS_DESKTOP } from "@/lib/platform";

/** Leads to the desktop app; nothing inside the app itself. */
export function DesktopAppCard() {
    if (IS_DESKTOP) return null;
    return (
        <section aria-labelledby="desktop-app-card" className="flex flex-col items-start gap-3 border border-line p-5">
            <h2 id="desktop-app-card" className="caps-label text-foreground-muted">
                L’app StemHub
            </h2>
            <p className="text-lg font-bold leading-snug">Chaque sauvegarde dans FL Studio devient une version.</p>
            <DirectionLink href="/download">Obtenir l’app</DirectionLink>
        </section>
    );
}
