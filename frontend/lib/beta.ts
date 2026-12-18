import { apiFetch } from "@/lib/api";

/** The DAWs the backend accepts (schemas.BetaSignupCreate.daw). */
export const BETA_DAWS = [
    { value: "fl_studio", label: "FL Studio" },
    { value: "ableton", label: "Ableton" },
    { value: "logic", label: "Logic" },
    { value: "reaper", label: "Reaper" },
    { value: "bitwig", label: "Bitwig" },
    { value: "other", label: "Autre" },
] as const;

/** How the producer describes themself (schemas.BetaSignupCreate.level). */
export const BETA_LEVELS = [
    { value: "beginner", label: "Je débute" },
    { value: "hobbyist", label: "Passionné" },
    { value: "semi_pro", label: "Semi-pro" },
    { value: "pro", label: "Pro" },
] as const;

export type BetaDaw = (typeof BETA_DAWS)[number]["value"];
export type BetaLevel = (typeof BETA_LEVELS)[number]["value"];

export const BETA_MESSAGE_MAX_LENGTH = 1000;

export interface BetaSignup {
    email: string;
    daw: BetaDaw;
    level: BetaLevel;
    message: string;
    accept_privacy: boolean;
}

/** Puts the producer on the beta list. The answer is the same whether the email was already there or not. */
export function joinBeta(signup: BetaSignup): Promise<{ status: "registered" }> {
    return apiFetch("/beta-signups", {
        method: "POST",
        body: JSON.stringify({ ...signup, message: signup.message.trim() || null }),
        redirectOnUnauthorized: false,
    });
}
