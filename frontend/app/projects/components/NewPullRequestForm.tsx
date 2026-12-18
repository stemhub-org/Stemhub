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

/** Proposes bringing one branch into another; by default into main. Shown as a "proposal" in the app. */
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
            title="Propose a variation"
            footer={
                enoughBranches && (
                    <>
                        <Button variant="ghost" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" form="new-proposal" disabled={!canSubmit} loading={createPullRequest.isPending}>
                            Send proposal
                        </Button>
                    </>
                )
            }
        >
            {!enoughBranches ? (
                <p className="text-foreground-muted">You need a variation first, to try an idea without touching the Original Mix.</p>
            ) : (
                <form id="new-proposal" onSubmit={onSubmit} className="flex flex-col gap-5">
                    <p className="text-foreground-muted">
                        Ask for your variation to be brought into the Original Mix or another variation. Nothing changes until it&apos;s accepted.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Select label="From" options={options} value={sourceId} onChange={setSourceId} />
                        <Select label="Into" options={options} value={targetId} onChange={setTargetId} />
                    </div>
                    {sourceId === targetId && <p className="-mt-2 text-sm text-foreground-muted">Pick two different variations.</p>}
                    <label className="flex flex-col gap-2">
                        <span className="caps-label text-foreground-muted">Title</span>
                        <Input
                            value={title}
                            maxLength={255}
                            placeholder="Louder drop on the chorus"
                            onChange={(event) => setTitle(event.target.value)}
                        />
                    </label>
                    <label className="flex flex-col gap-2">
                        <span className="caps-label text-foreground-muted">What to listen for (optional)</span>
                        <Textarea
                            value={description}
                            rows={3}
                            placeholder="What changed, and what should they listen for?"
                            onChange={(event) => setDescription(event.target.value)}
                        />
                    </label>
                    {createPullRequest.isError && (
                        <p role="alert" className="text-sm text-signal-text">
                            {errorMessage(createPullRequest.error, "Couldn't send the proposal")}
                        </p>
                    )}
                </form>
            )}
        </Dialog>
    );
}
