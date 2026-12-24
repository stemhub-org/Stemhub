"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Globe2, LockKeyhole, SlidersHorizontal, Users, Trash2, type LucideIcon } from "lucide-react";
import { PROJECT_VISIBILITY } from "@/components/NewProjectModal";
import { useToast } from "@/components/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { errorMessage } from "@/lib/api";
import { PROJECT_CATEGORIES } from "@/lib/categories";
import {
    COLLABORATOR_ROLES,
    useCollaborators,
    useDeleteProject,
    useInviteCollaborator,
    useRemoveCollaborator,
    useUpdateProject,
    type CollaboratorRole,
} from "@/lib/queries";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Collaborator, ProjectDetail } from "@/types/project";

interface ProjectSettingsProps {
    project: ProjectDetail;
    currentUserId: string | null;
}

const roleLabel = (role: string) => COLLABORATOR_ROLES.find(({ value }) => value === role)?.label ?? role;

/** The owner's controls: the project's details, who works on it, and deleting it. */
export function ProjectSettings({ project, currentUserId }: ProjectSettingsProps) {
    if (project.owner.id !== currentUserId) return null;
    return (
        <div className="settings-fields project-preferences">
            <DetailsSection project={project} />
            <CollaboratorsSection projectId={project.id} />
            <DangerZone project={project} />
        </div>
    );
}

/** One row of the settings: what it is on the left, its fields on the right. */
function Section({ icon: Icon, title, aside, danger, children }: { icon: LucideIcon; title: string; aside: string; danger?: boolean; children: ReactNode }) {
    return (
        <section className="preference-panel" data-danger={danger}>
            <div className="panel-intro">
                <Icon aria-hidden="true" size={19} strokeWidth={1.7} />
                <h2 className={cn("text-lg font-bold", danger && "text-signal-text")}>{title}</h2>
                <p className="text-sm text-foreground-muted">{aside}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-5">{children}</div>
        </section>
    );
}

function DetailsSection({ project }: { project: ProjectDetail }) {
    const toast = useToast();
    const updateProject = useUpdateProject(project.id);
    const [name, setName] = useState(project.name);
    const [description, setDescription] = useState(project.description ?? "");
    const [category, setCategory] = useState(project.category);
    const [visibility, setVisibility] = useState<"private" | "public">(project.is_public ? "public" : "private");

    const changes = {
        ...(name.trim() !== project.name && { name: name.trim() }),
        ...(description.trim() !== (project.description ?? "") && { description: description.trim() || null }),
        ...(category !== project.category && { category }),
        ...((visibility === "public") !== project.is_public && { is_public: visibility === "public" }),
    };
    const changed = Object.keys(changes).length > 0;

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!changed || !name.trim()) return;
        updateProject.mutate(changes, {
            onSuccess: () => toast.success("Modifications enregistrées."),
            onError: (error) => toast.error(errorMessage(error, "Impossible d’enregistrer tes modifications")),
        });
    };

    return (
        <Section icon={SlidersHorizontal} title="Détails du projet" aside="Choisis comment ton projet apparaît dans la liste.">
            <form onSubmit={onSubmit} className="flex flex-col gap-5">
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Nom</span>
                    <Input required value={name} onChange={(event) => setName(event.target.value)} />
                </label>
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Description</span>
                    <Textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
                </label>
                <ChoiceChips legend="Catégorie" options={PROJECT_CATEGORIES} value={category} onChange={setCategory} />
                <fieldset>
                    <legend className="caps-label text-foreground-muted mb-2">Visibilité</legend>
                    <div className="visibility-cards">
                        {PROJECT_VISIBILITY.map(({ value, label }) => {
                            const Icon = value === "private" ? LockKeyhole : Globe2;
                            return (
                                <label key={value}>
                                    <input
                                        type="radio"
                                        name="visibility"
                                        aria-label={label}
                                        checked={visibility === value}
                                        onChange={() => setVisibility(value)}
                                    />
                                    <Icon size={16} />
                                    <strong>{label}</strong>
                                    <small>{value === "private" ? "Toi et tes collaborateurs" : "Visible dans Explorer"}</small>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>
                <div className="save-row" data-dirty={changed}>
                    {changed && (
                        <Button
                            type="button"
                            variant="ghost"
                            disabled={updateProject.isPending}
                            onClick={() => {
                                setName(project.name);
                                setDescription(project.description ?? "");
                                setCategory(project.category);
                                setVisibility(project.is_public ? "public" : "private");
                            }}
                        >
                            Annuler
                        </Button>
                    )}
                    <Button
                        type="submit"
                        disabled={!changed || !name.trim()}
                        loading={updateProject.isPending}
                    >
                        Enregistrer
                    </Button>
                </div>
            </form>
        </Section>
    );
}

function CollaboratorsSection({ projectId }: { projectId: string }) {
    const toast = useToast();
    const collaborators = useCollaborators(projectId);
    const invite = useInviteCollaborator(projectId);
    const [username, setUsername] = useState("");
    const [role, setRole] = useState<CollaboratorRole>("Viewer");
    const [leaving, setLeaving] = useState<Collaborator | null>(null);

    const onInvite = (event: FormEvent) => {
        event.preventDefault();
        const name = username.trim();
        if (!name) return;
        invite.mutate(
            { username: name, role },
            {
                onSuccess: () => {
                    toast.success(`${name} a rejoint le projet (accès\u00a0: ${roleLabel(role)}).`);
                    setUsername("");
                },
            },
        );
    };

    return (
        <Section icon={Users} title="Collaborateurs" aside="Invite des producteurs et gère leurs accès.">
            <form onSubmit={onInvite} className="invite-grid">
                <label className="flex min-w-0 flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Inviter par nom d’utilisateur</span>
                    {/* a search field, so browsers don't fill in the owner's own login */}
                    <Input
                        type="search"
                        name="invite-producer"
                        value={username}
                        autoComplete="off"
                        spellCheck={false}
                        className="[&::-webkit-search-cancel-button]:hidden"
                        invalid={invite.isError}
                        onChange={(event) => {
                            setUsername(event.target.value);
                            invite.reset();
                        }}
                        placeholder="Son nom d’utilisateur StemHub"
                    />
                </label>
                <Select label="Accès" options={COLLABORATOR_ROLES} value={role} onChange={setRole} />
                <Button type="submit" icon={<UserPlus size={16} aria-hidden="true" />} loading={invite.isPending} disabled={!username.trim()}>
                    Inviter
                </Button>
            </form>
            {invite.isError && (
                <p role="alert" className="-mt-2 text-sm text-signal-text">
                    {errorMessage(invite.error, "Impossible d’inviter cette personne")}
                </p>
            )}

            {collaborators.isError && (
                <ErrorState title="Impossible de charger les collaborateurs" error={collaborators.error} onRetry={() => void collaborators.refetch()} />
            )}
            {collaborators.isPending && <div aria-hidden="true" className="h-16 bg-foreground/[0.04]" />}
            {collaborators.data?.length === 0 && (
                <p className="border border-dashed border-line px-4 py-6 text-sm text-foreground-muted">
                    Personne d’autre sur ce projet. Invite quelqu’un avec son nom d’utilisateur StemHub.
                </p>
            )}
            {collaborators.data && collaborators.data.length > 0 && (
                <ul className="border border-line">
                    {collaborators.data.map((collaborator) => {
                        const name = collaborator.user?.username ?? "Compte inconnu";
                        return (
                            <li
                                key={collaborator.user_id}
                                className="flex min-h-16 flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0"
                            >
                                {/* on a phone, the role and Remove go under the name rather than squeezing it */}
                                <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-3">
                                    <Avatar
                                        src={collaborator.user?.avatar_url}
                                        alt={name}
                                        name={name}
                                        className="size-9 shrink-0 object-cover"
                                    />
                                    <div className="flex min-w-0 flex-col">
                                        <span title={name} className="truncate text-sm font-bold">
                                            {name}
                                        </span>
                                        <span className="text-xs whitespace-nowrap text-foreground-muted">
                                            Membre depuis le {formatDate(collaborator.created_at)}
                                        </span>
                                    </div>
                                </div>
                                <div className="ml-auto flex items-center gap-3">
                                    <Badge>{roleLabel(collaborator.role)}</Badge>
                                    <Button variant="remove" size="sm" onClick={() => setLeaving(collaborator)}>
                                        Retirer
                                    </Button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            <RemoveDialog projectId={projectId} collaborator={leaving} onClose={() => setLeaving(null)} />
        </Section>
    );
}

function RemoveDialog({ projectId, collaborator, onClose }: { projectId: string; collaborator: Collaborator | null; onClose: () => void }) {
    const toast = useToast();
    const remove = useRemoveCollaborator(projectId);
    const name = collaborator?.user?.username ?? "cette personne";

    const onConfirm = () => {
        if (!collaborator) return;
        remove.mutate(collaborator.user_id, {
            onSuccess: () => {
                toast.success(`${name} n’a plus accès au projet.`);
                onClose();
            },
        });
    };

    return (
        <Dialog
            open={collaborator !== null}
            onClose={onClose}
            title="Retirer du projet"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        Annuler
                    </Button>
                    <Button variant="danger" loading={remove.isPending} onClick={onConfirm}>
                        Retirer {name}
                    </Button>
                </>
            }
        >
            <p className="text-foreground-muted">{name} n’aura plus accès à ce projet. Ses versions restent dans l’historique.</p>
            {remove.isError && (
                <p role="alert" className="mt-3 text-sm text-signal-text">
                    {errorMessage(remove.error, "Impossible de retirer cette personne")}
                </p>
            )}
        </Dialog>
    );
}

function DangerZone({ project }: { project: ProjectDetail }) {
    const [confirming, setConfirming] = useState(false);
    return (
        <Section
            icon={Trash2}
            title="Supprimer le projet"
            aside="Toutes les versions, variantes et propositions seront supprimées. Tes fichiers locaux restent sur ton ordinateur."
            danger
        >
            <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="min-w-0 text-sm break-all">
                    Supprimer <strong>{project.name}</strong> pour tout le monde
                </p>
                <Button variant="danger" className="border border-signal" onClick={() => setConfirming(true)}>
                    Supprimer le projet
                </Button>
            </div>
            {confirming && <DeleteDialog project={project} onClose={() => setConfirming(false)} />}
        </Section>
    );
}

function DeleteDialog({ project, onClose }: { project: ProjectDetail; onClose: () => void }) {
    const router = useRouter();
    const toast = useToast();
    const deleteProject = useDeleteProject(project.id);
    const [typed, setTyped] = useState("");
    const matches = typed.trim() === project.name;

    const onConfirm = (event: FormEvent) => {
        event.preventDefault();
        if (!matches) return;
        deleteProject.mutate(undefined, {
            onSuccess: () => {
                toast.success(`${project.name} a été supprimé.`);
                router.push("/dashboard/projects");
            },
        });
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title="Supprimer le projet"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        Annuler
                    </Button>
                    <Button
                        type="submit"
                        form="delete-project"
                        variant="danger"
                        className="border border-signal"
                        disabled={!matches}
                        loading={deleteProject.isPending}
                    >
                        Supprimer définitivement
                    </Button>
                </>
            }
        >
            <form id="delete-project" onSubmit={onConfirm} className="flex flex-col gap-4">
                <p className="text-foreground-muted">
                    Toutes les versions, variantes et propositions de <strong className="text-foreground">{project.name}</strong> seront
                    supprimées. Tes fichiers restent sur ton ordinateur.
                </p>
                <label className="flex flex-col gap-2">
                    <span className="caps-label text-foreground-muted">Écris le nom du projet pour confirmer</span>
                    <Input
                        autoFocus
                        autoComplete="off"
                        value={typed}
                        onChange={(event) => setTyped(event.target.value)}
                        placeholder={project.name}
                    />
                </label>
                {deleteProject.isError && (
                    <p role="alert" className="text-sm text-signal-text">
                        {errorMessage(deleteProject.error, "Impossible de supprimer le projet")}
                    </p>
                )}
            </form>
        </Dialog>
    );
}
