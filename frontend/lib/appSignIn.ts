// Signing the StemHub desktop app in from the browser: the app opens
// /auth/app?challenge=…, and gets a code back through a stemhub:// link that only
// it can use (backend/src/stemhub/app_sign_in.py).

const KEY = "app_sign_in";
/** As long as the app waits for its answer. */
const LIFETIME_MS = 10 * 60 * 1000;

/** The SHA-256 of a secret the app keeps, in base64url. */
export const isAppChallenge = (value: string | null): value is string => value !== null && /^[A-Za-z0-9_-]{43}$/.test(value);

/** The user signs in first, in this tab: `homeAfterSignIn` then leads back to the app's page. */
export function rememberAppSignIn(challenge: string): void {
    sessionStorage.setItem(KEY, JSON.stringify({ challenge, until: Date.now() + LIFETIME_MS }));
}

/** Where to go once signed in: the dashboard, or the app that is waiting for this sign-in. */
export function homeAfterSignIn(): string {
    const waiting = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!waiting) return "/dashboard";
    const { challenge, until } = JSON.parse(waiting) as { challenge: string; until: number };
    return isAppChallenge(challenge) && until > Date.now() ? `/auth/app?challenge=${challenge}` : "/dashboard";
}

/** The browser asks the user, then opens the app. */
export function openApp(code: string): void {
    window.location.assign(`stemhub://sign-in?code=${encodeURIComponent(code)}`);
}
