"use client";

import { useState, type KeyboardEvent } from "react";
import { UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { COLLABORATOR_ROLES, type CollaboratorInvite, type CollaboratorRole } from "@/lib/queries";

interface CollaboratorPickerProps {
    invites: CollaboratorInvite[];
    onChange: (invites: CollaboratorInvite[]) => void;
    /** the owner can't invite themselves */
    ownUsername?: string;
}

/** People to invite once the project exists. Names are only checked by the API then, as it has no user search. */
export function CollaboratorPicker({ invites, onChange, ownUsername }: CollaboratorPickerProps) {
    const [username, setUsername] = useState("");
    const [role, setRole] = useState<CollaboratorRole>("Viewer");
    const [problem, setProblem] = useState("");

    const add = () => {
        const name = username.trim();
        if (!name) return;
        if (ownUsername && name.toLowerCase() === ownUsername.toLowerCase()) {
            setProblem("C’est toi\u00a0: le projet est déjà à toi.");
            return;
        }
        if (invites.some((invite) => invite.username.toLowerCase() === name.toLowerCase())) {
            setProblem(`${name} est déjà dans la liste.`);
            return;
        }
        onChange([...invites, { username: name, role }]);
        setUsername("");
    };

    // Enter adds the name here; it must not create the project around it
    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        add();
    };

    return (
        <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="mb-2 caps-label text-foreground-muted">Collaborateurs</legend>
            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
                <label className="flex min-w-0 flex-col gap-2">
                    <span className="sr-only">Son nom d’utilisateur StemHub</span>
                    {/* a search field, so browsers don't fill in the owner's own login */}
                    <Input
                        type="search"
                        value={username}
                        autoComplete="off"
                        spellCheck={false}
                        className="[&::-webkit-search-cancel-button]:hidden"
                        invalid={Boolean(problem)}
                        aria-describedby={problem ? "collaborator-picker-problem" : undefined}
                        onChange={(event) => {
                            setUsername(event.target.value);
                            setProblem("");
                        }}
                        onKeyDown={onKeyDown}
                        placeholder="Son nom d’utilisateur StemHub"
                    />
                </label>
                <Select label="Accès" hideLabel options={COLLABORATOR_ROLES} value={role} onChange={setRole} />
                <Button type="button" variant="secondary" icon={<UserPlus size={16} aria-hidden="true" />} disabled={!username.trim()} onClick={add}>
                    Ajouter
                </Button>
            </div>
            {problem ? (
                <p id="collaborator-picker-problem" role="alert" className="text-sm text-signal-text">
                    {problem}
                </p>
            ) : (
                invites.length === 0 && <p className="text-sm text-foreground-muted">Facultatif. L’accès est donné dès que le projet existe.</p>
            )}
            {invites.length > 0 && (
                <ul className="border border-line">
                    {invites.map((invite) => (
                        <li key={invite.username} className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
                            <Avatar alt={invite.username} name={invite.username} className="size-8 shrink-0" />
                            <span title={invite.username} className="min-w-0 flex-1 truncate text-sm font-bold">
                                {invite.username}
                            </span>
                            <Badge>{COLLABORATOR_ROLES.find(({ value }) => value === invite.role)?.label}</Badge>
                            <Button
                                type="button"
                                variant="remove"
                                size="sm"
                                aria-label={`Retirer ${invite.username}`}
                                onClick={() => onChange(invites.filter((other) => other !== invite))}
                            >
                                Retirer
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </fieldset>
    );
}
