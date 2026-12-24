"use client";

import { useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import { PasswordVisibilityToggle } from "@/components/PasswordVisibilityToggle";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { useChangeEmail, useChangePassword, useDeleteAccount } from "@/lib/account";
import { apiFetchResponse, errorMessage } from "@/lib/api";
import { filenameFromContentDisposition, saveBlob } from "@/lib/download";
import { useLogout } from "@/lib/useLogout";
import type { UserProfile } from "@/types/user";
import { Block } from "./Block";

const DELETION_GRACE_DAYS = 30;
const EMPTY_PASSWORDS = { current_password: "", new_password: "", confirm_password: "" };

export function AccountTab({ user }: { user: UserProfile }) {
    return (
        <div className="flex flex-col">
            <EmailBlock user={user} />
            <PasswordBlock user={user} />
            <ExportBlock />
            <DeleteBlock user={user} />
        </div>
    );
}

function EmailBlock({ user }: { user: UserProfile }) {
    const toast = useToast();
    const changeEmail = useChangeEmail();
    const [email, setEmail] = useState(user.email);
    const unchanged = !email.trim() || email.trim() === user.email;

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (unchanged) return;
        changeEmail.mutate(
            { new_email: email.trim() },
            {
                onSuccess: () => toast.success("Email modifié."),
                onError: (error) => toast.error(errorMessage(error, "Impossible de changer ton email.")),
            },
        );
    };

    return (
        <Block title="Email" aside="L’adresse où StemHub t’écrit, et avec laquelle tu te connectes.">
            <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-[1_1_18rem]">
                    <Field label="Adresse email" htmlFor="settings-email">
                        <Input
                            id="settings-email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                    </Field>
                </div>
                <Button type="submit" variant="secondary" disabled={unchanged} loading={changeEmail.isPending}>
                    Changer d’email
                </Button>
            </form>
        </Block>
    );
}

function PasswordBlock({ user }: { user: UserProfile }) {
    const toast = useToast();
    const changePassword = useChangePassword();
    const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);
    const [showCurrent, setShowCurrent] = useState(false);
    // one toggle for the new password and its confirmation, as on sign-up
    const [showNew, setShowNew] = useState(false);
    const [problem, setProblem] = useState("");

    const set = (field: keyof typeof EMPTY_PASSWORDS) => (value: string) => setPasswords((current) => ({ ...current, [field]: value }));

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        setProblem("");
        if (!passwords.current_password || !passwords.new_password || !passwords.confirm_password) {
            setProblem("Remplis les trois champs.");
            return;
        }
        if (passwords.new_password !== passwords.confirm_password) {
            setProblem("Les deux nouveaux mots de passe sont différents.");
            return;
        }
        changePassword.mutate(
            { current_password: passwords.current_password, new_password: passwords.new_password },
            {
                onSuccess: () => {
                    toast.success("Mot de passe modifié.");
                    setPasswords(EMPTY_PASSWORDS);
                },
                onError: (error) => setProblem(errorMessage(error, "Impossible de changer ton mot de passe.")),
            },
        );
    };

    return (
        <Block title="Mot de passe" aside="Choisis-en un que tu n’utilises nulle part ailleurs.">
            <form onSubmit={onSubmit} className="flex flex-col gap-5">
                <Field label="Mot de passe actuel" htmlFor="settings-current-password">
                    <div className="relative">
                        <Input
                            id="settings-current-password"
                            type={showCurrent ? "text" : "password"}
                            autoComplete="current-password"
                            value={passwords.current_password}
                            onChange={(event) => set("current_password")(event.target.value)}
                            className="pr-11"
                        />
                        <PasswordVisibilityToggle visible={showCurrent} onToggle={() => setShowCurrent(!showCurrent)} />
                    </div>
                </Field>
                <div className="grid gap-5 md:grid-cols-2">
                    <Field
                        label="Nouveau mot de passe"
                        htmlFor="settings-new-password"
                        hint={
                            <PasswordStrengthMeter
                                id="settings-new-password-strength"
                                password={passwords.new_password}
                                userInputs={[user.username, user.email]}
                            />
                        }
                    >
                        <div className="relative">
                            <Input
                                id="settings-new-password"
                                type={showNew ? "text" : "password"}
                                autoComplete="new-password"
                                aria-describedby="settings-new-password-strength"
                                value={passwords.new_password}
                                onChange={(event) => set("new_password")(event.target.value)}
                                className="pr-11"
                            />
                            <PasswordVisibilityToggle visible={showNew} onToggle={() => setShowNew(!showNew)} />
                        </div>
                    </Field>
                    <Field label="Confirmer le nouveau mot de passe" htmlFor="settings-confirm-password">
                        <Input
                            id="settings-confirm-password"
                            type={showNew ? "text" : "password"}
                            autoComplete="new-password"
                            value={passwords.confirm_password}
                            onChange={(event) => set("confirm_password")(event.target.value)}
                        />
                    </Field>
                </div>
                {problem && (
                    <p role="alert" className="text-sm text-signal-text">
                        {problem}
                    </p>
                )}
                <Button type="submit" variant="secondary" className="self-start" loading={changePassword.isPending}>
                    Changer le mot de passe
                </Button>
            </form>
        </Block>
    );
}

function ExportBlock() {
    const toast = useToast();
    const [exporting, setExporting] = useState(false);

    const onExport = async () => {
        setExporting(true);
        try {
            const response = await apiFetchResponse("/auth/me/export");
            const filename = filenameFromContentDisposition(response.headers.get("Content-Disposition")) ?? "stemhub-donnees.json";
            saveBlob(await response.blob(), filename);
        } catch (error) {
            toast.error(errorMessage(error, "Impossible d’exporter tes données."));
        } finally {
            setExporting(false);
        }
    };

    return (
        <Block
            title="Tes données"
            aside={
                "Une copie JSON de tout ce que StemHub garde sur toi\u00a0: ton profil, tes projets et leur historique, tes " +
                "contributions et tes connexions. Les fichiers audio sont listés, et se téléchargent depuis chaque projet."
            }
        >
            <Button variant="secondary" className="self-start" icon={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={onExport}>
                Télécharger mes données
            </Button>
        </Block>
    );
}

function DeleteBlock({ user }: { user: UserProfile }) {
    const [confirming, setConfirming] = useState(false);
    return (
        <Block
            title="Supprimer le compte"
            danger
            aside={`Ton compte et tes projets sont supprimés. Tu as ${DELETION_GRACE_DAYS} jours pour changer d’avis.`}
        >
            <Button variant="danger" className="self-start border border-signal" onClick={() => setConfirming(true)}>
                Supprimer mon compte
            </Button>
            {confirming && <DeleteDialog user={user} onClose={() => setConfirming(false)} />}
        </Block>
    );
}

function DeleteDialog({ user, onClose }: { user: UserProfile; onClose: () => void }) {
    const toast = useToast();
    const logout = useLogout();
    const deleteAccount = useDeleteAccount();
    const [typed, setTyped] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    const onConfirm = (event: FormEvent) => {
        event.preventDefault();
        if (typed !== user.username) return;
        deleteAccount.mutate(
            { confirm_username: typed, password: password || undefined },
            {
                onSuccess: ({ erased_at }) => {
                    const date = new Date(erased_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
                    toast.success(`Ton compte sera supprimé le ${date}. Reconnecte-toi avant pour annuler.`);
                    void logout();
                },
            },
        );
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title="Supprimer le compte"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        Annuler
                    </Button>
                    <Button
                        type="submit"
                        form="delete-account"
                        variant="danger"
                        className="border border-signal"
                        disabled={typed !== user.username}
                        loading={deleteAccount.isPending}
                    >
                        Supprimer mon compte
                    </Button>
                </>
            }
        >
            <form id="delete-account" onSubmit={onConfirm} className="flex flex-col gap-5">
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-foreground-muted">
                    <li>Toutes tes sessions sont fermées, et ton profil et tes projets sont masqués tout de suite.</li>
                    <li>Au bout de {DELETION_GRACE_DAYS} jours, ton compte, tes projets et leurs fichiers sont supprimés définitivement.</li>
                    <li>Tes versions et propositions dans les projets des autres restent, sans ton nom.</li>
                    <li>Te reconnecter dans les {DELETION_GRACE_DAYS} jours annule la suppression.</li>
                </ul>
                <Field label={`Écris ton nom d’utilisateur, ${user.username}, pour confirmer`} htmlFor="delete-confirm-username">
                    <Input
                        id="delete-confirm-username"
                        autoComplete="off"
                        autoFocus
                        value={typed}
                        onChange={(event) => setTyped(event.target.value)}
                    />
                </Field>
                <Field
                    label="Mot de passe"
                    htmlFor="delete-password"
                    hint={
                        <p id="delete-password-hint" className="text-xs text-foreground-muted">
                            Laisse vide si tu te connectes seulement avec Google.
                        </p>
                    }
                >
                    <div className="relative">
                        <Input
                            id="delete-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            aria-describedby="delete-password-hint"
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            className="pr-11"
                        />
                        <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                    </div>
                </Field>
                {deleteAccount.error && (
                    <p role="alert" className="text-sm text-signal-text">
                        {errorMessage(deleteAccount.error, "Impossible de supprimer ton compte.")}
                    </p>
                )}
            </form>
        </Dialog>
    );
}
