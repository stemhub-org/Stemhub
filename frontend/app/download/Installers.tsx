"use client";

import Link from "next/link";
import { Download } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import type { Installer } from "@/lib/appRelease";
import { formatBytes } from "@/lib/format";
import { useHydrated } from "@/lib/useHydrated";

type System = "mac" | "windows";

interface Props {
    version: string;
    mac: Installer | null;
    windows: Installer | null;
}

const SYSTEMS: { id: System; name: string; firstOpening: string }[] = [
    {
        id: "mac",
        name: "macOS",
        firstOpening: "Ouvre StemHub une première fois, puis va dans Réglages Système › Confidentialité et sécurité et clique sur « Ouvrir quand même ».",
    },
    {
        id: "windows",
        name: "Windows",
        firstOpening: "Si Windows affiche un avertissement, clique sur « Informations complémentaires », puis sur « Exécuter quand même ».",
    },
];

/** The visitor's system; null on a phone, or any other the app doesn't run on. */
function visitorSystem(): System | null {
    // an iPad says it is a Mac, but no Mac has a touch screen
    if (/Macintosh/.test(navigator.userAgent)) return navigator.maxTouchPoints > 1 ? null : "mac";
    return /Windows NT/.test(navigator.userAgent) ? "windows" : null;
}

/** Until there is an installer. */
export function JoinBeta() {
    return (
        <Link href="/beta" className={`${buttonClasses("primary", "lg")} w-full`}>
            Rejoindre la bêta
        </Link>
    );
}

/** One button per installer, the visitor's own system first and in full. */
export function Installers({ version, ...installers }: Props) {
    const hydrated = useHydrated();
    const own = hydrated ? visitorSystem() : null;
    const available = SYSTEMS.flatMap((system) => {
        const installer = installers[system.id];
        return installer ? [{ ...system, installer }] : [];
    }).sort((a, b) => Number(b.id === own) - Number(a.id === own));

    return (
        <>
            <ul className="flex flex-col gap-3">
                {available.map(({ id, name, installer }) => (
                    <li key={id}>
                        <a href={installer.url} className={`${buttonClasses(id === own ? "primary" : "secondary", "lg")} w-full rounded-full`}>
                            <Download size={16} aria-hidden="true" />
                            Télécharger pour {name}
                            <span className="font-normal opacity-70">{formatBytes(installer.size)}</span>
                        </a>
                    </li>
                ))}
            </ul>
            <p className="text-sm text-foreground-muted">Version {version}. Sur Mac&nbsp;: Intel et Apple Silicon. Sur PC&nbsp;: Windows 64 bits.</p>
            <section aria-labelledby="first-opening" className="flex flex-col gap-3 border-t border-line pt-6 text-sm">
                <h2 id="first-opening" className="text-base font-semibold">
                    À la première ouverture
                </h2>
                <p className="text-foreground-muted">Pendant la bêta, l’app n’est pas encore signée : ton ordinateur te demande de confirmer.</p>
                <dl className="flex flex-col gap-3">
                    {available.map(({ id, name, firstOpening }) => (
                        <div key={id}>
                            <dt className="font-semibold">{name}</dt>
                            <dd className="text-foreground-muted">{firstOpening}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </>
    );
}
