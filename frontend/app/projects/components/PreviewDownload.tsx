"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiFetchResponse, errorMessage } from "@/lib/api";
import { previewFilename, saveBlob } from "@/lib/download";
import { useToast } from "@/components/ToastProvider";

export function PreviewDownload({ projectId, projectName }: { projectId: string; projectName: string }) {
    const [isDownloading, setIsDownloading] = useState(false);
    const toast = useToast();

    const handleDownloadPreview = async () => {
        setIsDownloading(true);
        try {
            const response = await apiFetchResponse(`/projects/${projectId}/preview`);
            const blob = await response.blob();
            const type = response.headers.get("content-type") || blob.type;
            saveBlob(blob, previewFilename(response.headers.get("content-disposition"), type, projectName));
        } catch (error) {
            toast.error(errorMessage(error, "Impossible de télécharger l’audio."));
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <Button
            variant="icon"
            size="sm"
            icon={<Download size={16} aria-hidden="true" />}
            loading={isDownloading}
            aria-label="Télécharger l’audio"
            title="Télécharger l’audio"
            onClick={() => void handleDownloadPreview()}
        />
    );
}
