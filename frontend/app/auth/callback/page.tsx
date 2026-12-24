"use client";

import { Suspense, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandFigure } from "@/app/components/BrandMark";
import { useToast } from "@/components/ToastProvider";
import { StatusLed } from "@/components/ui/StatusLed";
import { homeAfterSignIn } from "@/lib/appSignIn";
import { saveAccessToken } from "@/lib/authToken";

function SigningIn() {
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-foreground">
            <BrandFigure className="h-12 w-auto" />
            <div role="status">
                <StatusLed status="syncing" label="Connexion en cours" />
            </div>
        </div>
    );
}

function AuthCallbackContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const toast = useToast();
    // Effects run twice in development; the notice must show once.
    const handled = useRef(false);

    useEffect(() => {
        if (handled.current) return;
        handled.current = true;
        const token = searchParams.get("token");
        if (token) {
            // Google sign-in has no "remember me": a one-day session.
            saveAccessToken(token, { remember: false });
        }
        if (searchParams.get("account_restored") === "1") {
            toast.success("Bon retour\u00a0! La suppression de ton compte est annulée.");
        }
        router.push(homeAfterSignIn());
    }, [router, searchParams, toast]);

    return <SigningIn />;
}

export default function AuthCallback() {
    return (
        <Suspense fallback={<SigningIn />}>
            <AuthCallbackContent />
        </Suspense>
    );
}
