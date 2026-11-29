"use client";

import { FileAudio } from "lucide-react";
import { formatBytes } from "@/lib/format";
import type { AssetSummary } from "@/types/project";

// Splits an asset's path so its folder can be shown dimmed before its file
// name. Uses only `path`: `name` is a display name (no extension), not the
// last path segment, so it can't be used to split the path.
function pathParts(asset: AssetSummary): { folder: string; name: string } {
    if (!asset.path) return { folder: "", name: asset.name };
    const lastSlash = asset.path.lastIndexOf("/");
    return {
        folder: asset.path.slice(0, lastSlash + 1),
        name: asset.path.slice(lastSlash + 1),
    };
}

interface ProjectFileListProps {
    assets: AssetSummary[];
    hasVersion: boolean;
    isLoading?: boolean;
    loadError?: string | null;
}

function emptyMessage(hasVersion: boolean, isLoading?: boolean, loadError?: string | null): string {
    if (!hasVersion) return "No versions on this branch yet. Save in FL Studio with the plugin to create the first one.";
    if (isLoading) return "Loading audio & MIDI files…";
    if (loadError) return "Couldn't load the file list for this version.";
    return "No audio & MIDI files in this version.";
}

export function ProjectFileList({ assets, hasVersion, isLoading, loadError }: ProjectFileListProps) {
    return (
        <section aria-labelledby="project-files" className="border border-line">
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
                <h2 id="project-files" className="text-lg font-bold">
                    Files
                </h2>
                <span className="caps-label text-foreground-muted">Audio &amp; MIDI</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_4rem_5rem] gap-4 border-b border-line px-5 py-2.5 caps-label text-foreground-muted">
                <span>Path</span>
                <span>Type</span>
                <span className="text-right">Size</span>
            </div>
            {isLoading || assets.length === 0 ? (
                <p className="px-5 py-8 text-sm text-foreground-muted" aria-live="polite">
                    {emptyMessage(hasVersion, isLoading, loadError)}
                </p>
            ) : (
                <ul role="list">
                    {assets.map((asset) => {
                        const { folder, name } = pathParts(asset);
                        return (
                            <li
                                key={asset.id}
                                className="grid grid-cols-[minmax(0,1fr)_4rem_5rem] items-center gap-4 border-b border-line px-5 py-3 last:border-b-0"
                            >
                                <span className="flex min-w-0 items-center gap-3" title={asset.path}>
                                    <FileAudio size={16} strokeWidth={1.75} className="shrink-0 text-foreground-muted" aria-hidden="true" />
                                    <span className="truncate text-sm">
                                        <span className="text-foreground-muted">{folder}</span>
                                        <span className="font-semibold">{name}</span>
                                    </span>
                                </span>
                                <span className="text-sm text-foreground-muted">{asset.file_type ?? "—"}</span>
                                <span className="text-right text-sm tabular-nums text-foreground-muted">{formatBytes(asset.size_bytes)}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
