"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiFetch, errorMessage } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";

interface AudioUploadButtonProps {
    projectId: string;
    /** the project already has audio: the button is then a small icon in the player */
    replace?: boolean;
    onSuccess?: () => void;
}

/** Uploads the project's audio, the mixdown everyone hears on its page. */
export function AudioUploadButton({ projectId, replace = false, onSuccess }: AudioUploadButtonProps) {
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const toast = useToast();

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
            setIsUploading(true);
            const formData = new FormData();
            formData.append("preview", file);
            await apiFetch(`/projects/${projectId}/preview`, { method: "POST", body: formData });
            onSuccess?.();
        } catch (error) {
            toast.error(errorMessage(error, "Impossible d’envoyer l’audio. Réessaie."));
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const pick = () => fileInputRef.current?.click();
    const icon = <Upload size={16} aria-hidden="true" />;

    return (
        <>
            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="audio/mpeg, audio/wav, audio/mp3, .mp3, .wav"
                className="hidden"
                disabled={isUploading}
                aria-hidden="true"
            />
            {replace ? (
                <Button variant="icon" size="sm" icon={icon} loading={isUploading} aria-label="Remplacer l’audio" title="Remplacer l’audio" onClick={pick} />
            ) : (
                <Button icon={icon} loading={isUploading} onClick={pick}>
                    {isUploading ? "Envoi…" : "Ajouter l’audio"}
                </Button>
            )}
        </>
    );
}
