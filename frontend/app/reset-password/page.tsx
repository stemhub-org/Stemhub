"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { AuthShell } from "@/components/AuthShell";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import { PasswordVisibilityToggle } from "@/components/PasswordVisibilityToggle";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { apiFetch, errorMessage } from "@/lib/api";
import { PASSWORD_MIN_LENGTH, newPasswordError } from "@/lib/validation";

type Problem = { field: "password" | "confirm"; message: string };

/** After the #, so that it is sent to no server (backend/src/stemhub/password_reset.py). */
const tokenInAddress = () => new URLSearchParams(window.location.hash.slice(1)).get("token");

export default function ResetPasswordPage() {
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [problem, setProblem] = useState<Problem | null>(null);
    const reset = useMutation({
        mutationFn: () =>
            apiFetch<unknown>("/auth/password/reset", {
                method: "POST",
                body: JSON.stringify({ token: tokenInAddress() ?? "", new_password: password }),
                redirectOnUnauthorized: false,
            }),
        onError: (error) => setProblem({ field: "confirm", message: errorMessage(error) }),
    });

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        const weak = newPasswordError(password);
        if (weak) return setProblem({ field: "password", message: weak });
        if (password !== confirmation) return setProblem({ field: "confirm", message: "The passwords don't match." });
        setProblem(null);
        reset.mutate();
    };

    const errorOf = (field: Problem["field"]) => (problem?.field === field ? problem.message : null);

    return (
        <AuthShell title="Choose a" highlight="new password" lead="It replaces the old one, and signs you out everywhere else.">
            {reset.isSuccess ? (
                <div className="flex flex-col gap-5">
                    <div role="status" className="flex flex-col gap-3">
                        <p className="text-lg font-bold">Your password is changed</p>
                        <p className="text-foreground-muted">Log in with it here, or in the StemHub app.</p>
                    </div>
                    <Link href="/login" className={buttonClasses("primary", "lg")}>
                        Log in
                    </Link>
                </div>
            ) : (
                <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                    <Field
                        label="New password"
                        htmlFor="reset-password"
                        error={errorOf("password")}
                        hint={
                            <>
                                <p id="reset-password-hint" className="text-xs text-foreground-muted">
                                    At least {PASSWORD_MIN_LENGTH} characters.
                                </p>
                                <PasswordStrengthMeter id="reset-password-strength" password={password} />
                            </>
                        }
                    >
                        <div className="relative">
                            <Input
                                id="reset-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                required
                                invalid={errorOf("password") !== null}
                                aria-describedby={`reset-password-hint reset-password-strength${errorOf("password") ? " reset-password-error" : ""}`}
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                className="pr-11"
                            />
                            <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                        </div>
                    </Field>
                    <Field label="Confirm password" htmlFor="reset-confirm" error={errorOf("confirm")}>
                        <Input
                            id="reset-confirm"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            invalid={errorOf("confirm") !== null}
                            aria-describedby={errorOf("confirm") ? "reset-confirm-error" : undefined}
                            value={confirmation}
                            onChange={(event) => setConfirmation(event.target.value)}
                        />
                    </Field>
                    <Button type="submit" size="lg" loading={reset.isPending} className="mt-1 w-full">
                        Change my password
                    </Button>
                    <p className="text-center text-sm text-foreground-muted">
                        Has your link expired?{" "}
                        <Link href="/forgot-password" className="font-bold text-foreground hover:underline">
                            Get a new one
                        </Link>
                    </p>
                </form>
            )}
        </AuthShell>
    );
}
