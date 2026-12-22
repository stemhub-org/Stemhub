// What the app's pages can ask the app core (src/preload exposes it as window.stemhub).

export const SESSION_CHANNELS = {
    read: "session:read",
    save: "session:save",
    clear: "session:clear",
    changed: "session:changed",
} as const;

export interface StemhubBridge {
    session: {
        /** The signed-in user's access token, or null while signed out. */
        token(): string | null;
        save(token: string, remember: boolean): void;
        clear(): void;
    };
}
