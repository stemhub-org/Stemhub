import { AudioUploadButton } from "./AudioUploadButton";

interface ProjectPageHeaderProps {
    ownerUsername: string;
    projectName: string;
    branchName: string;
    description: string;
    /** all the versions of the project, undefined while loading */
    versionCount?: number;
    projectId?: string;
    onUploadSuccess?: () => void;
}

export function ProjectPageHeader({
    ownerUsername,
    projectName,
    branchName,
    description,
    versionCount,
    projectId,
    onUploadSuccess,
}: ProjectPageHeaderProps) {
    return (
        <header className="flex flex-wrap items-end justify-between gap-6">
            <div className="min-w-0">
                <p className="caps-label text-foreground-muted">
                    {ownerUsername} · {branchName}
                </p>
                <h1 className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-display text-title font-extrabold lining-nums uppercase">
                    <span className="break-words">{projectName}</span>
                    {/* a label stuck on the title, like on a studio tape */}
                    {versionCount !== undefined && (
                        <span className="inline-block rotate-3 bg-primary px-2 py-1 font-sans text-xs font-extrabold tracking-[0.12em] text-primary-foreground">
                            {versionCount === 1 ? "1 version" : `${versionCount} versions`}
                        </span>
                    )}
                </h1>
                {description && <p className="mt-3 max-w-2xl text-foreground-muted">{description}</p>}
            </div>
            <AudioUploadButton projectId={projectId} onSuccess={onUploadSuccess} />
        </header>
    );
}
