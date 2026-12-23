"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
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

const WELCOME = IS_DESKTOP
    ? { title: "Welcome", highlight: "to the StemHub app", lead: "Sign in to your account. From then on, every FL Studio save is kept on StemHub." }
    : { title: "Welcome", highlight: "back", lead: "Your versions are where you left them. Pick up the session." };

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
            if (data?.account_restored) toast.success("Welcome back! Your account deletion has been cancelled.");
            // Start the new session without data cached for a previous user.
            queryClient.clear();
            router.push(homeAfterSignIn());
        } catch (err) {
            setError(errorMessage(err, "Wrong email or password."));
            setPending(false);
        }
    };

    return (
        <AuthShell {...WELCOME}>
            <div className="flex flex-col gap-6">
                {/* the desktop app has its own: it signs in through the browser */}
                <GoogleSignIn label="Continue with Google" />
                <div className="flex items-center gap-3" aria-hidden="true">
                    <span className="h-px flex-1 bg-line" />
                    <span className="caps-label text-foreground-muted">or</span>
                    <span className="h-px flex-1 bg-line" />
                </div>

                <form onSubmit={onSubmit} className="flex flex-col gap-5">
                    <Field label="Email" htmlFor="login-email">
                        <Input id="login-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                    </Field>
                    {/* a wrong email or password is shown under the password, the field people retype */}
                    <Field label="Password" htmlFor="login-password" error={error}>
                        <div className="relative">
                            <Input
                                id="login-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                required
                                invalid={Boolean(error)}
                                aria-describedby={error ? "login-password-error" : undefined}
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                className="pr-11"
                            />
                            <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                        </div>
                    </Field>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Checkbox
                            name="remember-me"
                            label="Remember me for 30 days"
                            checked={rememberMe}
                            onChange={(event) => setRememberMe(event.target.checked)}
                        />
                        <Link href="/forgot-password" className="text-sm text-foreground-muted underline-offset-4 hover:text-foreground hover:underline">
                            Forgot your password?
                        </Link>
                    </div>
                    <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
                        Log in
                    </Button>
                </form>

                <p className="text-center text-sm text-foreground-muted">
                    New to StemHub?{" "}
                    <Link href="/register" className="inline-flex items-center gap-1 font-bold text-foreground hover:underline">
                        Create an account
                        <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
}
