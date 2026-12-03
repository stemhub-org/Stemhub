"use client";

import { useDeferredValue, useEffect, useState } from "react";
import {
    loadPasswordStrength,
    type PasswordStrength,
    type PasswordStrengthChecker,
    type StrengthScore,
} from "@/lib/passwordStrength";

// the kit's colours: Signal for a weak one, Slate in between, Lime once it's good; the word always says it too
const LEVELS: Record<StrengthScore, { label: string; color: string }> = {
    0: { label: "Very weak", color: "bg-signal" },
    1: { label: "Weak", color: "bg-signal" },
    2: { label: "Fair", color: "bg-slate" },
    3: { label: "Good", color: "lime-marker" },
    4: { label: "Strong", color: "lime-marker" },
};

interface Props {
    password: string;
    /** Things the password should not be built from, such as the username or email. */
    userInputs?: string[];
    id?: string;
}

/** Shows how hard the password being typed would be to guess, with zxcvbn's advice. */
export function PasswordStrengthMeter({ password, userInputs = [], id }: Props) {
    const [check, setCheck] = useState<PasswordStrengthChecker | null>(null);
    const deferredPassword = useDeferredValue(password);
    const inputsKey = userInputs.join("\n");

    useEffect(() => {
        let cancelled = false;
        loadPasswordStrength()
            .then((loaded) => {
                if (!cancelled) setCheck(() => loaded);
            })
            .catch(() => undefined); // The form works without the meter.
        return () => {
            cancelled = true;
        };
    }, []);

    if (!deferredPassword || !check) return null;

    const strength: PasswordStrength = check(deferredPassword, inputsKey.split("\n"));
    const level = LEVELS[strength.score];
    const advice = strength.warning ?? strength.suggestions[0] ?? null;
    // A very weak password still lights one segment, in red.
    const filled = Math.max(strength.score, 1);

    return (
        <div id={id} aria-live="polite" className="flex flex-col gap-1.5">
            <div className="flex gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((segment) => (
                    <div
                        key={segment}
                        data-testid="strength-segment"
                        className={`h-1.5 flex-1 transition-colors duration-300 ${
                            filled >= segment ? level.color : "bg-foreground/[0.08]"
                        }`}
                    />
                ))}
            </div>
            <p className="text-xs text-foreground-muted">
                Password strength: <span className="font-bold text-foreground">{level.label}</span>
                {advice && <span> · {advice}</span>}
            </p>
        </div>
    );
}
