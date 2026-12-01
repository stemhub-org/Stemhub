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
                onSuccess: () => toast.success("Email updated."),
                onError: (error) => toast.error(errorMessage(error, "Couldn't change your email.")),
            },
        );
    };

    return (
        <Block title="Email" aside="Where StemHub writes to you, and what you sign in with.">
            <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-[1_1_18rem]">
                    <Field label="Email Address" htmlFor="settings-email">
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
                    Change email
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
            setProblem("Please fill in all fields.");
            return;
        }
        if (passwords.new_password !== passwords.confirm_password) {
            setProblem("The new passwords do not match.");
            return;
        }
        changePassword.mutate(
            { current_password: passwords.current_password, new_password: passwords.new_password },
            {
                onSuccess: () => {
                    toast.success("Password updated.");
                    setPasswords(EMPTY_PASSWORDS);
                },
                onError: (error) => setProblem(errorMessage(error, "Couldn't change your password.")),
            },
        );
    };

    return (
        <Block title="Password" aside="Use one you don't use anywhere else.">
            <form onSubmit={onSubmit} className="flex flex-col gap-5">
                <Field label="Current Password" htmlFor="settings-current-password">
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
                        label="New Password"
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
                    <Field label="Confirm New Password" htmlFor="settings-confirm-password">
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
                    Update password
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
            const filename = filenameFromContentDisposition(response.headers.get("Content-Disposition")) ?? "stemhub-data.json";
            saveBlob(await response.blob(), filename);
        } catch (error) {
            toast.error(errorMessage(error, "Couldn't export your data."));
        } finally {
            setExporting(false);
        }
    };

    return (
        <Block
            title="Your data"
            aside={
                "A JSON copy of everything StemHub holds about you: your profile, your projects and their history, " +
                "your contributions and your sign-ins. Audio files are listed, and downloaded from each project."
            }
        >
            <Button variant="secondary" className="self-start" icon={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={onExport}>
                Download my data
            </Button>
        </Block>
    );
}

function DeleteBlock({ user }: { user: UserProfile }) {
    const [confirming, setConfirming] = useState(false);
    return (
        <Block
            title="Delete account"
            danger
            aside={`Your account and your projects are removed. You have ${DELETION_GRACE_DAYS} days to change your mind.`}
        >
            <Button variant="danger" className="self-start border border-signal" onClick={() => setConfirming(true)}>
                Delete my account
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
                    const date = new Date(erased_at).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
                    toast.success(`Your account will be deleted on ${date}. Sign in before then to cancel.`);
                    void logout();
                },
            },
        );
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title="Delete account"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        form="delete-account"
                        variant="danger"
                        className="border border-signal"
                        disabled={typed !== user.username}
                        loading={deleteAccount.isPending}
                    >
                        Delete my account
                    </Button>
                </>
            }
        >
            <form id="delete-account" onSubmit={onConfirm} className="flex flex-col gap-5">
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-foreground-muted">
                    <li>You are signed out everywhere, and your profile and projects are hidden at once.</li>
                    <li>After {DELETION_GRACE_DAYS} days, your account and your projects, with their files, are deleted for good.</li>
                    <li>Your versions and proposals in other people&apos;s projects stay, without your name.</li>
                    <li>Signing in again within {DELETION_GRACE_DAYS} days cancels the deletion.</li>
                </ul>
                <Field label={`Type your username, ${user.username}, to confirm`} htmlFor="delete-confirm-username">
                    <Input
                        id="delete-confirm-username"
                        autoComplete="off"
                        autoFocus
                        value={typed}
                        onChange={(event) => setTyped(event.target.value)}
                    />
                </Field>
                <Field
                    label="Password"
                    htmlFor="delete-password"
                    hint={
                        <p id="delete-password-hint" className="text-xs text-foreground-muted">
                            Leave empty if you only sign in with Google.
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
                        {errorMessage(deleteAccount.error, "Couldn't delete your account.")}
                    </p>
                )}
            </form>
        </Dialog>
    );
}
