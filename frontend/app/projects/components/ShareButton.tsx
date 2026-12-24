"use client";

import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ToastProvider";

/** Copies the project's link. A private project's link only opens for its people, and the notice says so. */
export function ShareButton({ projectId, isPublic, variant = "secondary" }: { projectId: string; isPublic: boolean; variant?: "secondary" | "ghost" }) {
    const toast = useToast();

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(`${window.location.origin}/projects?id=${projectId}`);
            toast.success(isPublic ? "Lien copié." : "Lien copié. Le projet est privé\u00a0: seuls ses collaborateurs peuvent l’ouvrir.");
        } catch {
            toast.error("Impossible de copier le lien. Copie l’adresse de la page.");
        }
    };

    return (
        <Button variant={variant} onClick={() => void copyLink()}>
            Partager
        </Button>
    );
}
