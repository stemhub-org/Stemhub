"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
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
        <AuthShell title="Forgot your" highlight="password?" lead="It happens. We email you a link to choose a new one.">
            <div className="flex flex-col gap-6">
                {ask.isSuccess ? (
                    <div role="status" className="flex flex-col gap-3">
                        <p className="text-lg font-bold">Check your email</p>
                        {/* never says whether the email has an account */}
                        <p className="wrap-anywhere text-foreground-muted">
                            If {ask.variables} has a StemHub account, a link is on its way. It works once, for 30 minutes. Look in your spam too.
                        </p>
                        <Button variant="secondary" onClick={() => ask.reset()} className="mt-2">
                            Use another email
                        </Button>
                    </div>
                ) : (
                    <form onSubmit={onSubmit} className="flex flex-col gap-5">
                        <Field label="Email" htmlFor="forgot-email" error={ask.isError ? errorMessage(ask.error) : null}>
                            <Input
                                id="forgot-email"
                                type="email"
                                autoComplete="email"
                                required
                                invalid={ask.isError}
                                aria-describedby={ask.isError ? "forgot-email-error" : undefined}
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                            />
                        </Field>
                        <Button type="submit" size="lg" loading={ask.isPending} className="w-full">
                            Email me a link
                        </Button>
                    </form>
                )}
                <p className="text-center text-sm text-foreground-muted">
                    Remember it?{" "}
                    <Link href="/login" className="inline-flex items-center gap-1 font-bold text-foreground hover:underline">
                        Log in
                        <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
}
