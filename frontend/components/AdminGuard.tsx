"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getAccessToken } from "@/lib/authToken";
import { useCurrentUser } from "@/lib/queries";

/** Shows the admin pages to admins only; anyone else is sent back to the app or to sign in. */
export default function AdminGuard({ children }: { children: ReactNode }) {
    const router = useRouter();
    const { data: user, isError } = useCurrentUser();

    useEffect(() => {
        if (!getAccessToken() || isError) router.replace("/login");
        else if (user && !user.is_admin) router.replace("/dashboard");
    }, [router, user, isError]);

    if (!user?.is_admin) return <div aria-hidden="true" className="h-screen bg-background" />;
    return <>{children}</>;
}
