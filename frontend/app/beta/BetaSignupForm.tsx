"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { errorMessage } from "@/lib/api";
import { BETA_DAWS, BETA_LEVELS, BETA_MESSAGE_MAX_LENGTH, joinBeta, type BetaDaw, type BetaLevel } from "@/lib/beta";

type FieldName = "email" | "consent" | "form";
type Problem = { field: FieldName; message: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The pre-registration form, then a thank-you in its place once sent. */
export function BetaSignupForm() {
    const [email, setEmail] = useState("");
    const [daw, setDaw] = useState<BetaDaw>("fl_studio");
    const [level, setLevel] = useState<BetaLevel>("hobbyist");
    const [message, setMessage] = useState("");
    const [acceptPrivacy, setAcceptPrivacy] = useState(false);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [pending, setPending] = useState(false);
    const [done, setDone] = useState(false);

    const errorOf = (field: FieldName) => (problem?.field === field ? problem.message : null);

    const check = (): Problem | null => {
        if (!EMAIL_PATTERN.test(email.trim())) return { field: "email", message: "Entre une adresse email valide." };
        if (!acceptPrivacy) return { field: "consent", message: "Accepte la politique de confidentialité pour rejoindre la bêta." };
        return null;
    };

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        const found = check();
        setProblem(found);
        if (found) return;

        setPending(true);
        try {
            await joinBeta({ email: email.trim(), daw, level, message, accept_privacy: acceptPrivacy });
            setDone(true);
        } catch (err) {
            setProblem({ field: "form", message: errorMessage(err, "Impossible d’enregistrer ta pré-inscription. Réessaie dans un instant.") });
        } finally {
            setPending(false);
        }
    };

    if (done) {
        return (
            <div role="status" className="flex flex-col gap-4">
                <span className="flex size-12 items-center justify-center rounded-full bg-foreground text-background">
                    <Check size={24} aria-hidden="true" />
                </span>
                <h2 className="text-2xl">C’est noté.</h2>
                <p className="text-foreground-muted">
                    Tu es sur la liste de la bêta. On t’écrit à <strong className="text-foreground">{email.trim()}</strong> dès qu’une
                    place s’ouvre pour toi.
                </p>
                <Link href="/" className="auth-link self-start">
                    Retour à l’accueil
                </Link>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
                <Field label="Email" htmlFor="beta-email" error={errorOf("email")}>
                    <Input
                        id="beta-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="toi@email.com"
                        required
                        invalid={Boolean(errorOf("email"))}
                        aria-describedby={errorOf("email") ? "beta-email-error" : undefined}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                </Field>
                <ChoiceChips legend="Ton DAW" options={BETA_DAWS} value={daw} onChange={setDaw} />
                <ChoiceChips legend="Ton niveau" options={BETA_LEVELS} value={level} onChange={setLevel} />
                <Field
                    label={"Comment tu gères tes versions\u00a0? (facultatif)"}
                    htmlFor="beta-message"
                    hint={<p className="text-xs text-foreground-muted">Ça nous aide à choisir les testeurs.</p>}
                >
                    <Textarea
                        id="beta-message"
                        name="message"
                        rows={3}
                        placeholder="Dossiers, noms de fichiers, cloud…"
                        maxLength={BETA_MESSAGE_MAX_LENGTH}
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                    />
                </Field>
                <div className="flex flex-col gap-2">
                    <Checkbox
                        name="accept-privacy"
                        checked={acceptPrivacy}
                        onChange={(event) => setAcceptPrivacy(event.target.checked)}
                        label={
                            <>
                                J’accepte d’être contacté pour la bêta, selon la{" "}
                                <Link href="/privacy" target="_blank" className="auth-link">
                                    politique de confidentialité
                                </Link>
                                .
                            </>
                        }
                    />
                    {errorOf("consent") && (
                        <p role="alert" className="text-sm text-signal-text">
                            {errorOf("consent")}
                        </p>
                    )}
                </div>
                <Button type="submit" size="lg" loading={pending} className="w-full">
                    Rejoindre la bêta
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
                    Connexion
                </Link>
            </p>
        </div>
    );
}
