// Replaces the web app's lib/authToken.ts (renderer.config.ts): the app core
// keeps the token, so that it can save versions with no window open.
import type { StemhubBridge } from "../shared/bridge";

declare global {
    interface Window {
        stemhub: StemhubBridge;
    }
}

export function getAccessToken(): string | null {
    return window.stemhub.session.token();
}

export function saveAccessToken(token: string, { remember }: { remember: boolean }): void {
    window.stemhub.session.save(token, remember);
}

export function clearAccessToken(): void {
    window.stemhub.session.clear();
}
