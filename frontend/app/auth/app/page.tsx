"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui/Button";
import { StatusLed } from "@/components/ui/StatusLed";
import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { isAppChallenge, openApp, rememberAppSignIn } from "@/lib/appSignIn";
import { queryKeys } from "@/lib/queries";
import { useLogout } from "@/lib/useLogout";
import type { UserProfile } from "@/types/user";

/** The desktop app sends its user here to sign in; they go back to it with one click. */
export default function AppSignInPage() {
    return (
        <AuthShell title="Back to" highlight="the app" lead="You sign in here, then go on in the StemHub app.">
            <Suspense>
                <AppSignIn />
            </Suspense>
        </AuthShell>
    );
}

function AppSignIn() {
    const challenge = useSearchParams().get("challenge");
    if (!isAppChallenge(challenge)) {
        return (
            <p role="alert" className="text-foreground-muted">
                This link isn&apos;t complete. Go back to the StemHub app and click &quot;Sign in with your browser&quot; again.
            </p>
        );
    }
    return <SignedInAs challenge={challenge} />;
}

function SignedInAs({ challenge }: { challenge: string }) {
    const router = useRouter();
    const logOut = useLogout();
    // not useCurrentUser: being signed out is expected here, and must lead back to this page
    const me = useQuery<UserProfile, ApiError>({
        queryKey: queryKeys.currentUser,
        queryFn: () => apiFetch<UserProfile>("/auth/me", { redirectOnUnauthorized: false }),
    });
    const open = useMutation<{ code: string }, ApiError>({
        mutationFn: () => apiFetch<{ code: string }>("/auth/app/code", { method: "POST", body: JSON.stringify({ challenge }), redirectOnUnauthorized: false }),
        onSuccess: ({ code }) => openApp(code),
    });
    // also when the session ended while this page was open
    const isSignedOut = (me.error?.isUnauthorized || open.error?.isUnauthorized) ?? false;

    useEffect(() => {
        if (!isSignedOut) return;
        rememberAppSignIn(challenge);
        router.replace("/login");
    }, [isSignedOut, challenge, router]);

    if (me.error && !isSignedOut) {
        return (
            <div className="flex flex-col gap-5">
                <p role="alert" className="text-signal-text">{errorMessage(me.error)}</p>
                <Button variant="secondary" onClick={() => void me.refetch()}>Try again</Button>
            </div>
        );
    }
    if (!me.data) {
        return (
            <div role="status">
                <StatusLed status="syncing" label="Checking who is signed in" />
            </div>
        );
    }
    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
                <p className="caps-label text-foreground-muted">Signed in as</p>
                <p className="text-lg font-bold wrap-anywhere">{me.data.username}</p>
                <p className="text-sm wrap-anywhere text-foreground-muted">{me.data.email}</p>
            </div>
            <Button size="lg" loading={open.isPending} onClick={() => open.mutate()} className="w-full">
                Open StemHub
            </Button>
            <Button
                variant="ghost"
                onClick={() => {
                    rememberAppSignIn(challenge);
                    void logOut();
                }}
            >
                Use another account
            </Button>
            {open.isSuccess && (
                <p role="status" className="text-sm text-foreground-muted">
                    You can close this tab once StemHub is open. If nothing happened, click &quot;Open StemHub&quot; again.
                </p>
            )}
            {open.isError && (
                <p role="alert" className="text-sm text-signal-text">{errorMessage(open.error)}</p>
            )}
        </div>
    );
}
