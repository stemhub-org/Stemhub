"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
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
    if (/username/i.test(message)) return "username";
    if (/email/i.test(message)) return "email";
    if (/password/i.test(message)) return "password";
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
        if (password !== confirmPassword) return { field: "confirm", message: "The passwords don't match." };
        if (!acceptTerms) return { field: "terms", message: "Accept the Terms of Service and the Privacy Policy to continue." };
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
            const message = errorMessage(err, "Couldn't create your account.");
            setProblem({ field: fieldOf(message), message });
            setPending(false);
            return;
        }

        // the account exists: sign in with the same details, so nobody types them twice
        try {
            const data = await apiFetch<{ access_token?: string }>("/auth/login", {
                method: "POST",
                body: JSON.stringify({ email, password, remember_me: IS_DESKTOP }),
                redirectOnUnauthorized: false,
            });
            if (data?.access_token) saveAccessToken(data.access_token, { remember: IS_DESKTOP });
            queryClient.clear();
            toast.success("Welcome to StemHub. Your studio is ready.");
            router.push("/dashboard");
        } catch {
            toast.success("Your account is ready. Log in to open your studio.");
            router.push("/login");
        }
    };

    return (
        <AuthShell title="Join the" highlight="studio" lead="Every version of your FL Studio projects, saved. Free during the beta.">
            <div className="flex flex-col gap-6">
                {/* Google sign-in goes through the browser, which the desktop app does not do yet */}
                {!IS_DESKTOP && (
                    <>
                        <GoogleSignIn label="Continue with Google" />
                        <div className="flex items-center gap-3" aria-hidden="true">
                            <span className="h-px flex-1 bg-line" />
                            <span className="caps-label text-foreground-muted">or</span>
                            <span className="h-px flex-1 bg-line" />
                        </div>
                    </>
                )}

                <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                    <Field label="Username" htmlFor="register-username" error={errorOf("username")}>
                        <Input
                            id="register-username"
                            name="username"
                            autoComplete="username"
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
                            required
                            invalid={Boolean(errorOf("email"))}
                            aria-describedby={describedBy("email", "register-email")}
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                    </Field>
                    <Field
                        label="Password"
                        htmlFor="register-password"
                        error={errorOf("password")}
                        hint={
                            <>
                                <p id="register-password-hint" className="text-xs text-foreground-muted">
                                    At least {PASSWORD_MIN_LENGTH} characters.
                                </p>
                                <PasswordStrengthMeter id="register-password-strength" password={password} userInputs={[username, email]} />
                            </>
                        }
                    >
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
                                className="pr-11"
                            />
                            <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                        </div>
                    </Field>
                    <Field label="Confirm password" htmlFor="register-confirm" error={errorOf("confirm")}>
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
                    <div className="flex flex-col gap-2">
                        <Checkbox
                            name="accept-terms"
                            checked={acceptTerms}
                            onChange={(event) => setAcceptTerms(event.target.checked)}
                            label={
                                <>
                                    I accept the{" "}
                                    <Link href="/terms" target="_blank" className="font-bold text-foreground underline underline-offset-4">
                                        Terms of Service
                                    </Link>{" "}
                                    and the{" "}
                                    <Link href="/privacy" target="_blank" className="font-bold text-foreground underline underline-offset-4">
                                        Privacy Policy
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
                    <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
                        Create my account
                    </Button>
                    {errorOf("form") && (
                        <p role="alert" className="text-sm text-signal-text">
                            {errorOf("form")}
                        </p>
                    )}
                </form>

                <p className="text-center text-sm text-foreground-muted">
                    Already have an account?{" "}
                    <Link href="/login" className="inline-flex items-center gap-1 font-bold text-foreground hover:underline">
                        Log in
                        <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
}
