"use client";

import { Badge } from "@/components/ui/Badge";
import { DirectionLink } from "@/components/ui/DirectionLink";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatGrid } from "@/components/ui/StatGrid";
import { StatusLed } from "@/components/ui/StatusLed";
import { formatBytes, plural } from "@/lib/format";
import { IS_DESKTOP } from "@/lib/platform";
import { useStorageUsage } from "@/lib/queries";
import type { UserProfile } from "@/types/user";
import { Block } from "./Block";

export function IntegrationsTab({ user }: { user: UserProfile }) {
    // From GET /auth/me; an older backend omits it, which reads as not linked.
    const googleLinked = user.linked_providers?.includes("google") ?? false;

    return (
        <Block title="Applis connectées" aside={IS_DESKTOP ? "Les comptes avec lesquels tu te connectes." : "Les comptes avec lesquels tu te connectes, et l’app StemHub."}>
            <ul className="border border-line">
                <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <Badge>Connexion</Badge>
                    <span className="font-bold">Google</span>
                    <span className="ml-auto">
                        <StatusLed status={googleLinked ? "active" : "idle"} label={googleLinked ? "Lié" : "Non lié"} />
                    </span>
                    <p className="w-full max-w-prose text-sm text-foreground-muted">
                        {googleLinked ? "Tu peux te connecter avec Google." : `Connecte-toi avec Google, avec l’adresse ${user.email}, pour le lier.`}
                    </p>
                </li>
                {!IS_DESKTOP && (
                    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-4">
                        <Badge>App</Badge>
                        <span className="font-bold">StemHub pour macOS et Windows</span>
                        <span className="ml-auto">
                            <DirectionLink href="/download">Obtenir l’app</DirectionLink>
                        </span>
                        <p className="w-full max-w-prose text-sm text-foreground-muted">
                            Chaque sauvegarde dans FL Studio devient une version de ton projet.
                        </p>
                    </li>
                )}
            </ul>
        </Block>
    );
}

export function StorageTab() {
    const { data: usage, error, refetch } = useStorageUsage();
    const biggest = Math.max(1, ...(usage?.projects.map((project) => project.size_bytes) ?? []));

    return (
        <div className="flex flex-col">
            <Block title="Stockage" aside="Le stockage est gratuit pendant la bêta de StemHub. Pas de formule, pas de coordonnées bancaires.">
                {error && <ErrorState error={error} title="Impossible de charger ton stockage" onRetry={() => refetch()} />}
                {!error && !usage && <div aria-hidden="true" className="h-28 bg-foreground/[0.04]" />}
                {usage && (
                    <StatGrid
                        variant="display"
                        minCellWidth="10rem"
                        stats={[
                            { label: "Utilisé par tes projets", value: formatBytes(usage.total_bytes) },
                            { label: "Formule", value: "GRATUIT", hint: "Pendant la bêta" },
                        ]}
                    />
                )}
            </Block>
            {usage && (
                <Block title="Par projet" aside="Un fichier utilisé par plusieurs versions d’un projet n’est compté qu’une fois.">
                    {usage.projects.length === 0 ? (
                        <p className="text-sm text-foreground-muted">Pas encore de projet.</p>
                    ) : (
                        <ul className="border border-line">
                            {usage.projects.map((project) => (
                                <li key={project.id} className="flex flex-col gap-2 border-b border-line px-5 py-3.5 last:border-b-0">
                                    <div className="flex items-baseline justify-between gap-4">
                                        <span title={project.name} className="truncate font-bold">
                                            {project.name}
                                        </span>
                                        <span className="flex shrink-0 items-baseline gap-4 tabular-nums">
                                            <span className="text-xs text-foreground-muted">
                                                {plural(project.file_count, "fichier")}
                                            </span>
                                            <span className="w-20 text-right text-sm font-bold">{formatBytes(project.size_bytes)}</span>
                                        </span>
                                    </div>
                                    {/* each project's share, against the biggest one */}
                                    <span aria-hidden="true" className="block h-1.5 bg-foreground/[0.06]">
                                        <span className="block h-full bg-accent" style={{ width: `${(project.size_bytes / biggest) * 100}%` }} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Block>
            )}
        </div>
    );
}

export function NotificationsTab() {
    return (
        <Block title="Notifications" aside="Choisis les nouvelles que tu veux recevoir, et où.">
            <div className="flex flex-col gap-2 border border-line px-5 py-4">
                <StatusLed status="idle" label="Bientôt" />
                <p className="max-w-prose text-sm text-foreground-muted">Les notifications par email et dans l’app ne sont pas encore disponibles. Tu pourras les choisir ici.</p>
            </div>
        </Block>
    );
}
