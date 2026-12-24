"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AuthDivider, AuthShell } from "@/components/AuthShell";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { PasswordVisibilityToggle } from "@/components/PasswordVisibilityToggle";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { apiFetch, errorMessage } from "@/lib/api";
import { homeAfterSignIn } from "@/lib/appSignIn";
import { IS_DESKTOP } from "@/lib/platform";
import { saveAccessToken } from "@/lib/authToken";

const TITLE = IS_DESKTOP ? { title: "Connecte-", accent: "toi." } : { title: "Bon", accent: "retour." };

export default function LoginPage() {
    const router = useRouter();
    const queryClient = useQueryClient();
    const toast = useToast();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    // the app saves versions by itself, which stops when the session ends
    const [rememberMe, setRememberMe] = useState(IS_DESKTOP);
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        setError("");
        setPending(true);
        try {
            const data = await apiFetch<{ access_token?: string; account_restored?: boolean }>("/auth/login", {
                method: "POST",
                body: JSON.stringify({ email, password, remember_me: rememberMe }),
                redirectOnUnauthorized: false,
            });
            if (data?.access_token) saveAccessToken(data.access_token, { remember: rememberMe });
            if (data?.account_restored) toast.success("Bon retour\u00a0! La suppression de ton compte est annulée.");
            // Start the new session without data cached for a previous user.
            queryClient.clear();
            router.push(homeAfterSignIn());
        } catch (err) {
            setError(errorMessage(err, "Email ou mot de passe incorrect."));
            setPending(false);
        }
    };

    return (
        <AuthShell {...TITLE}>
            <div className="flex flex-col gap-4">
                {/* the desktop app has its own: it signs in through the browser */}
                <GoogleSignIn label="Continuer avec Google" />
                <AuthDivider />

                <form onSubmit={onSubmit} className="flex flex-col gap-4">
                    <Field label="Email" htmlFor="login-email">
                        <Input
                            id="login-email"
                            type="email"
                            autoComplete="email"
                            placeholder="toi@email.com"
                            required
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                    </Field>
                    {/* a wrong email or password is shown under the password, the field people retype */}
                    <Field label="Mot de passe" htmlFor="login-password" error={error}>
                        <div className="relative">
                            <Input
                                id="login-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                placeholder="Ton mot de passe"
                                required
                                invalid={Boolean(error)}
                                aria-describedby={error ? "login-password-error" : undefined}
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                            />
                            <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                        </div>
                    </Field>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Checkbox
                            name="remember-me"
                            label="Rester connecté 30 jours"
                            checked={rememberMe}
                            onChange={(event) => setRememberMe(event.target.checked)}
                        />
                        <Link href="/forgot-password" className="text-sm text-foreground-muted underline underline-offset-4 hover:text-foreground">
                            Mot de passe oublié&nbsp;?
                        </Link>
                    </div>
                    <Button type="submit" size="lg" loading={pending} className="w-full">
                        Se connecter
                    </Button>
                </form>

                <p className="text-center text-sm text-foreground-muted">
                    Pas encore de compte&nbsp;?{" "}
                    <Link href="/register" className="auth-link">
                        Créer un compte
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
}
