"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AuthDivider, AuthShell } from "@/components/AuthShell";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import { PasswordVisibilityToggle } from "@/components/PasswordVisibilityToggle";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { apiFetch, errorMessage } from "@/lib/api";
import { IS_DESKTOP } from "@/lib/platform";
import { saveAccessToken } from "@/lib/authToken";
import { PASSWORD_MIN_LENGTH, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, newPasswordError, usernameError } from "@/lib/validation";

type FieldName = "username" | "email" | "password" | "confirm" | "terms" | "form";
type Problem = { field: FieldName; message: string };

/** Puts the backend's message under the field it is about, or under the button when it's about none. */
function fieldOf(message: string): FieldName {
    if (/nom d’utilisateur|username/i.test(message)) return "username";
    if (/email/i.test(message)) return "email";
    if (/mot de passe|password/i.test(message)) return "password";
    return "form";
}

export default function RegisterPage() {
    const router = useRouter();
    const queryClient = useQueryClient();
    const toast = useToast();
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [acceptTerms, setAcceptTerms] = useState(false);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [pending, setPending] = useState(false);

    const errorOf = (field: FieldName) => (problem?.field === field ? problem.message : null);
    const describedBy = (field: FieldName, id: string) => (problem?.field === field ? `${id}-error` : undefined);

    const check = (): Problem | null => {
        const usernameProblem = usernameError(username);
        if (usernameProblem) return { field: "username", message: usernameProblem };
        const passwordProblem = newPasswordError(password);
        if (passwordProblem) return { field: "password", message: passwordProblem };
        if (password !== confirmPassword) return { field: "confirm", message: "Les deux mots de passe sont différents." };
        if (!acceptTerms) return { field: "terms", message: "Accepte les conditions et la politique de confidentialité pour continuer." };
        return null;
    };

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        const found = check();
        setProblem(found);
        if (found) return;

        setPending(true);
        try {
            await apiFetch("/auth/register", {
                method: "POST",
                body: JSON.stringify({ username, email, password, accept_terms: acceptTerms }),
                redirectOnUnauthorized: false,
            });
        } catch (err) {
            const message = errorMessage(err, "Impossible de créer ton compte.");
            setProblem({ field: fieldOf(message), message });
            setPending(false);
            return;
        }

        // the account exists: sign in with the same details, so nobody types them twice
        try {
            const data = await apiFetch<{ access_token?: string }>("/auth/login", {
                method: "POST",
                body: JSON.stringify({ email, password, remember_me: false }),
                redirectOnUnauthorized: false,
            });
            if (data?.access_token) saveAccessToken(data.access_token, { remember: false });
            queryClient.clear();
            toast.success("Bienvenue sur StemHub. Ton studio est prêt.");
            router.push("/dashboard");
        } catch {
            toast.success("Ton compte est prêt. Connecte-toi pour ouvrir ton studio.");
            router.push("/login");
        }
    };

    return (
        <AuthShell title="Crée ton" accent="compte." art="ribbons">
            <div className="flex flex-col gap-4">
                {/* Google sign-in goes through the browser, which the desktop app does not do yet */}
                {!IS_DESKTOP && (
                    <>
                        <GoogleSignIn label="S’inscrire avec Google" />
                        <AuthDivider />
                    </>
                )}

                <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
                    <Field label="Nom d’utilisateur" htmlFor="register-username" error={errorOf("username")}>
                        <Input
                            id="register-username"
                            name="username"
                            autoComplete="username"
                            placeholder="maya"
                            required
                            minLength={USERNAME_MIN_LENGTH}
                            maxLength={USERNAME_MAX_LENGTH}
                            invalid={Boolean(errorOf("username"))}
                            aria-describedby={describedBy("username", "register-username")}
                            value={username}
                            onChange={(event) => setUsername(event.target.value)}
                        />
                    </Field>
                    <Field label="Email" htmlFor="register-email" error={errorOf("email")}>
                        <Input
                            id="register-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            placeholder="toi@email.com"
                            required
                            invalid={Boolean(errorOf("email"))}
                            aria-describedby={describedBy("email", "register-email")}
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                    </Field>
                    <div className="flex flex-col gap-2">
                        <div className="grid items-start gap-4 sm:grid-cols-2">
                            <Field label="Mot de passe" htmlFor="register-password" error={errorOf("password")}>
                                <div className="relative">
                                    <Input
                                        id="register-password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
                                        autoComplete="new-password"
                                        required
                                        minLength={PASSWORD_MIN_LENGTH}
                                        invalid={Boolean(errorOf("password"))}
                                        aria-describedby={`register-password-hint register-password-strength${errorOf("password") ? " register-password-error" : ""}`}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                    />
                                    <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                                </div>
                            </Field>
                            <Field label="Confirmation" htmlFor="register-confirm" error={errorOf("confirm")}>
                                <Input
                                    id="register-confirm"
                                    name="confirm-password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    required
                                    invalid={Boolean(errorOf("confirm"))}
                                    aria-describedby={describedBy("confirm", "register-confirm")}
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                />
                            </Field>
                        </div>
                        <p id="register-password-hint" className="text-xs text-foreground-muted">
                            Au moins {PASSWORD_MIN_LENGTH} caractères
                        </p>
                        <PasswordStrengthMeter id="register-password-strength" password={password} userInputs={[username, email]} />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Checkbox
                            name="accept-terms"
                            checked={acceptTerms}
                            onChange={(event) => setAcceptTerms(event.target.checked)}
                            label={
                                <>
                                    J’accepte les{" "}
                                    <Link href="/terms" target="_blank" className="auth-link">
                                        conditions
                                    </Link>{" "}
                                    et la{" "}
                                    <Link href="/privacy" target="_blank" className="auth-link">
                                        politique de confidentialité
                                    </Link>
                                    .
                                </>
                            }
                        />
                        {errorOf("terms") && (
                            <p role="alert" className="text-sm text-signal-text">
                                {errorOf("terms")}
                            </p>
                        )}
                    </div>
                    <Button type="submit" size="lg" loading={pending} className="w-full">
                        Créer mon compte
                    </Button>
                    {errorOf("form") && (
                        <p role="alert" className="text-sm text-signal-text">
                            {errorOf("form")}
                        </p>
                    )}
                </form>

                <p className="text-center text-sm text-foreground-muted">
                    Déjà un compte&nbsp;?{" "}
                    <Link href="/login" className="auth-link">
                        Se connecter
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
}
