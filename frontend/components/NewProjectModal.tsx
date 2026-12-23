"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { CollaboratorPicker } from "@/components/CollaboratorPicker";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { errorMessage } from "@/lib/api";
import { PROJECT_CATEGORIES } from "@/lib/categories";
import { plural } from "@/lib/format";
import { inviteCollaborator, useCreateProject, useCurrentUser, type CollaboratorInvite } from "@/lib/queries";

export const PROJECT_VISIBILITY = [
    { value: "private", label: "Privé" },
    { value: "public", label: "Public" },
] as const;

interface NewProjectModalProps {
    open: boolean;
    onClose: () => void;
}

/** Creates a project, invites the producers picked for it, then opens it. */
export default function NewProjectModal({ open, onClose }: NewProjectModalProps) {
    if (!open) return null;
    return <NewProjectForm onClose={onClose} />;
}

function NewProjectForm({ onClose }: { onClose: () => void }) {
    const router = useRouter();
    const toast = useToast();
    const { data: user } = useCurrentUser();
    const createProject = useCreateProject();
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [category, setCategory] = useState("General");
    const [visibility, setVisibility] = useState<"private" | "public">("private");
    const [invites, setInvites] = useState<CollaboratorInvite[]>([]);
    // covers the invitations too, so a second click can't create the project twice
    const [sending, setSending] = useState(false);

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (!name.trim()) return;
        setSending(true);
        let created;
        try {
            created = await createProject.mutateAsync({
                name: name.trim(),
                description: description.trim() || null,
                category,
                is_public: visibility === "public",
            });
        } catch {
            // shown below the form from createProject.error
            setSending(false);
            return;
        }

        // the project exists now, so a refused name doesn't stop it: it's told, and can be invited again later
        const results = await Promise.allSettled(invites.map((invite) => inviteCollaborator(created.id, invite)));
        const invited = results.filter((result) => result.status === "fulfilled").length;
        toast.success(`${created.name} est prêt.${invited ? ` ${plural(invited, "personne invitée", "personnes invitées")}.` : ""}`);
        results.forEach((result, index) => {
            if (result.status === "rejected") {
                const reason = errorMessage(result.reason, "ajout impossible");
                toast.error(`Impossible d’inviter ${invites[index].username}\u00a0: ${reason}. Réessaie depuis les réglages du projet.`);
            }
        });
        onClose();
        router.push(`/projects?id=${created.id}`);
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title="Nouveau projet"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        Annuler
                    </Button>
                    <Button
                        type="submit"
                        form="new-project"
                        icon={<Plus size={16} aria-hidden="true" />}
                        loading={sending}
                        disabled={!name.trim()}
                    >
                        Créer le projet
                    </Button>
                </>
            }
        >
            <form id="new-project" onSubmit={onSubmit} className="flex flex-col gap-5">
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Nom du projet *</span>
                    <Input autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="Virée de nuit" />
                </label>
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Description</span>
                    <Textarea
                        rows={3}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="De quoi s’agit-il ? BPM, ambiance, ce qu’il reste à corriger…"
                    />
                </label>
                <ChoiceChips legend="Catégorie" options={PROJECT_CATEGORIES} value={category} onChange={setCategory} />
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                    <ChoiceChips legend="Visibilité" variant="joined" options={PROJECT_VISIBILITY} value={visibility} onChange={setVisibility} />
                    <p className="pb-2 text-sm text-foreground-muted">
                        {visibility === "public" ? "Tout le monde peut le trouver dans Explorer." : "Seulement toi et tes collaborateurs."}
                    </p>
                </div>
                <CollaboratorPicker invites={invites} onChange={setInvites} ownUsername={user?.username} />
                {createProject.isError && (
                    <p role="alert" className="text-sm text-signal-text">
                        {errorMessage(createProject.error, "Impossible de créer le projet")}
                    </p>
                )}
            </form>
        </Dialog>
    );
}
