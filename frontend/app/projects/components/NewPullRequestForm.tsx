"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { errorMessage } from "@/lib/api";
import { useCreatePullRequest } from "@/lib/queries";
import type { Branch } from "@/types/project";
import type { PullRequest } from "@/types/pullRequest";
import { branchDisplayName, MAIN_BRANCH } from "@/lib/branchName";

interface NewPullRequestDialogProps {
    open: boolean;
    onClose: () => void;
    projectId: string;
    /** The project's live branches. */
    branches: Branch[];
    onCreated: (pullRequest: PullRequest) => void;
}

/** Proposes bringing one branch into another; by default into main. Shown as a "proposition" in the app. */
export function NewPullRequestDialog({ open, onClose, ...rest }: NewPullRequestDialogProps) {
    if (!open) return null;
    return <NewPullRequestForm onClose={onClose} {...rest} />;
}

function NewPullRequestForm({ onClose, projectId, branches, onCreated }: Omit<NewPullRequestDialogProps, "open">) {
    const defaultTarget = branches.find((branch) => branch.name === MAIN_BRANCH) ?? branches[0];
    const [targetId, setTargetId] = useState(defaultTarget?.id ?? "");
    const [sourceId, setSourceId] = useState(branches.find((branch) => branch.id !== targetId)?.id ?? "");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const createPullRequest = useCreatePullRequest(projectId);

    const options = branches.map((branch) => ({ value: branch.id, label: branchDisplayName(branch.name) }));
    const enoughBranches = branches.length >= 2;
    const canSubmit = enoughBranches && sourceId !== "" && targetId !== "" && sourceId !== targetId && title.trim() !== "";

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!canSubmit) return;
        createPullRequest.mutate(
            {
                source_branch_id: sourceId,
                target_branch_id: targetId,
                title: title.trim(),
                ...(description.trim() ? { description: description.trim() } : {}),
            },
            { onSuccess: (created) => onCreated(created) },
        );
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title="Proposer une variante"
            footer={
                enoughBranches && (
                    <>
                        <Button variant="ghost" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button type="submit" form="new-proposal" disabled={!canSubmit} loading={createPullRequest.isPending}>
                            Envoyer la proposition
                        </Button>
                    </>
                )
            }
        >
            {!enoughBranches ? (
                <p className="text-foreground-muted">Crée d’abord une variante, pour tester une idée sans toucher au mix original.</p>
            ) : (
                <form id="new-proposal" onSubmit={onSubmit} className="flex flex-col gap-5">
                    <p className="text-foreground-muted">
                        Propose d’intégrer ta variante au mix original ou à une autre variante. Rien ne change tant qu’elle n’est pas acceptée.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Select label="De" options={options} value={sourceId} onChange={setSourceId} />
                        <Select label="Vers" options={options} value={targetId} onChange={setTargetId} />
                    </div>
                    {sourceId === targetId && <p className="-mt-2 text-sm text-foreground-muted">Choisis deux variantes différentes.</p>}
                    <label className="flex flex-col gap-2">
                        <span className="caps-label text-foreground-muted">Titre</span>
                        <Input
                            value={title}
                            maxLength={255}
                            placeholder="Drop plus fort au refrain"
                            onChange={(event) => setTitle(event.target.value)}
                        />
                    </label>
                    <label className="flex flex-col gap-2">
                        <span className="caps-label text-foreground-muted">À écouter (facultatif)</span>
                        <Textarea
                            value={description}
                            rows={3}
                            placeholder="Qu’est-ce qui change, et à quoi faire attention ?"
                            onChange={(event) => setDescription(event.target.value)}
                        />
                    </label>
                    {createPullRequest.isError && (
                        <p role="alert" className="text-sm text-signal-text">
                            {errorMessage(createPullRequest.error, "Impossible d’envoyer la proposition")}
                        </p>
                    )}
                </form>
            )}
        </Dialog>
    );
}
