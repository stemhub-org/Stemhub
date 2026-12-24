"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { apiFetch, errorMessage } from "@/lib/api";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const ask = useMutation({
        mutationFn: (address: string) =>
            apiFetch<unknown>("/auth/password/forgot", { method: "POST", body: JSON.stringify({ email: address }), redirectOnUnauthorized: false }),
    });

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        ask.mutate(email);
    };

    return (
        <AuthShell title="Mot de passe" accent={"oublié\u00a0?"}>
            <div className="flex flex-col gap-4">
                {ask.isSuccess ? (
                    <div role="status" className="flex flex-col gap-3">
                        <p className="text-lg font-medium">Regarde tes emails</p>
                        {/* never says whether the email has an account */}
                        <p className="wrap-anywhere text-foreground-muted">
                            Si {ask.variables} a un compte StemHub, un lien arrive. Il sert une seule fois, pendant 30 minutes. Regarde aussi dans tes spams.
                        </p>
                        <Button variant="secondary" onClick={() => ask.reset()} className="mt-2">
                            Utiliser un autre email
                        </Button>
                    </div>
                ) : (
                    <form onSubmit={onSubmit} className="flex flex-col gap-4">
                        <Field label="Email" htmlFor="forgot-email" error={ask.isError ? errorMessage(ask.error) : null}>
                            <Input
                                id="forgot-email"
                                type="email"
                                autoComplete="email"
                                placeholder="toi@email.com"
                                required
                                invalid={ask.isError}
                                aria-describedby={ask.isError ? "forgot-email-error" : undefined}
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                            />
                        </Field>
                        <Button type="submit" size="lg" loading={ask.isPending} className="w-full">
                            Recevoir un lien
                        </Button>
                    </form>
                )}
                <p className="text-center text-sm text-foreground-muted">
                    Tu t’en souviens&nbsp;?{" "}
                    <Link href="/login" className="auth-link">
                        Se connecter
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
}
