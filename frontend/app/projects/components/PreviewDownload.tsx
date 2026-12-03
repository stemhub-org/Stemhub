"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiFetchResponse } from "@/lib/api";
import { previewFilename, saveBlob } from "@/lib/download";
import { useToast } from "@/components/ToastProvider";

interface PreviewDownloadProps {
    projectId?: string | null;
    projectName?: string;
    hasPreview?: boolean;
    className?: string;
}

export function PreviewDownload({ projectId, projectName, hasPreview, className }: PreviewDownloadProps) {
    const [isDownloading, setIsDownloading] = useState(false);
    const toast = useToast();

    if (!hasPreview) return null;

    const handleDownloadPreview = async () => {
        if (!projectId || isDownloading) return;
        setIsDownloading(true);
        try {
            const response = await apiFetchResponse(`/projects/${projectId}/preview`);
            const blob = await response.blob();
            const filename = previewFilename(
                response.headers.get("content-disposition"),
                response.headers.get("content-type") || blob.type,
                projectName || "project",
            );
            saveBlob(blob, filename);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to download the preview");
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <Button
            variant="ghost"
            size="sm"
            icon={<Download size={14} aria-hidden="true" />}
            loading={isDownloading}
            onClick={handleDownloadPreview}
            className={className}
        >
            Download
        </Button>
    );
}
