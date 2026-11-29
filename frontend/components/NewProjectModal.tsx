"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { errorMessage } from "@/lib/api";
import { useCreateProject } from "@/lib/queries";

export const PROJECT_CATEGORIES = ["General", "Electronic", "Hip-Hop", "Pop", "Rock", "Jazz", "Classical", "Other"].map((name) => ({
    value: name,
    label: name,
}));

export const PROJECT_VISIBILITY = [
    { value: "private", label: "Private" },
    { value: "public", label: "Public" },
] as const;

interface NewProjectModalProps {
    open: boolean;
    onClose: () => void;
}

/** Creates a project, then opens it. */
export default function NewProjectModal({ open, onClose }: NewProjectModalProps) {
    if (!open) return null;
    return <NewProjectForm onClose={onClose} />;
}

function NewProjectForm({ onClose }: { onClose: () => void }) {
    const router = useRouter();
    const createProject = useCreateProject();
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [category, setCategory] = useState("General");
    const [visibility, setVisibility] = useState<"private" | "public">("private");

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (!name.trim()) return;
        try {
            const created = await createProject.mutateAsync({
                name: name.trim(),
                description: description.trim() || null,
                category,
                is_public: visibility === "public",
            });
            onClose();
            router.push(`/projects?id=${created.id}`);
        } catch {
            // shown below the form from createProject.error
        }
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title="New project"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        form="new-project"
                        icon={<Plus size={16} aria-hidden="true" />}
                        loading={createProject.isPending}
                        disabled={!name.trim()}
                    >
                        Create project
                    </Button>
                </>
            }
        >
            <form id="new-project" onSubmit={onSubmit} className="flex flex-col gap-5">
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Project name *</span>
                    <Input autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="Name your track" />
                </label>
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Description</span>
                    <Textarea
                        rows={3}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="What is it about? BPM, mood, what to fix next…"
                    />
                </label>
                <ChoiceChips legend="Category" options={PROJECT_CATEGORIES} value={category} onChange={setCategory} />
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                    <ChoiceChips legend="Visibility" variant="joined" options={PROJECT_VISIBILITY} value={visibility} onChange={setVisibility} />
                    <p className="pb-2 text-sm text-foreground-muted">
                        {visibility === "public" ? "Anyone can find it in Explore." : "Only you and your collaborators."}
                    </p>
                </div>
                {createProject.isError && (
                    <p role="alert" className="text-sm text-signal-text">
                        {errorMessage(createProject.error, "Couldn't create the project")}
                    </p>
                )}
            </form>
        </Dialog>
    );
}
