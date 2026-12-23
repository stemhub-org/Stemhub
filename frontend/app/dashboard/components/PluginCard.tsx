import { StatusLed } from "@/components/ui/StatusLed";

export function PluginCard() {
    return (
        <section aria-labelledby="plugin-card" className="flex flex-col gap-3 border border-line p-5">
            <h2 id="plugin-card" className="caps-label text-foreground-muted">
                Plugin StemHub
            </h2>
            <p className="text-lg font-bold leading-snug">Enregistre tes versions sans quitter FL Studio.</p>
            <StatusLed status="idle" label="Installeur bientôt disponible" />
        </section>
    );
}
