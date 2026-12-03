"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiFetch, errorMessage } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";

interface AudioUploadButtonProps {
    projectId?: string;
    onSuccess?: () => void;
}

export function AudioUploadButton({ projectId, onSuccess }: AudioUploadButtonProps) {
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const toast = useToast();

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || !projectId) return;

        try {
            setIsUploading(true);
            const formData = new FormData();
            formData.append("preview", file);
            await apiFetch(`/projects/${projectId}/preview`, { method: "POST", body: formData });
            onSuccess?.();
        } catch (error) {
            toast.error(errorMessage(error, "Failed to upload project preview. Please try again."));
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    return (
        <>
            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="audio/mpeg, audio/wav, audio/mp3, .mp3, .wav"
                className="hidden"
                disabled={!projectId || isUploading}
                aria-hidden="true"
            />
            <Button
                icon={<Upload size={16} aria-hidden="true" />}
                loading={isUploading}
                disabled={!projectId}
                onClick={() => fileInputRef.current?.click()}
            >
                {isUploading ? "Uploading…" : "Upload preview"}
            </Button>
        </>
    );
}
