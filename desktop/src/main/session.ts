// The signed-in session, shared by the app core and every window.
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

/** The operating system's own encryption (Electron's safeStorage). */
export interface Cipher {
    isAvailable(): boolean;
    encrypt(text: string): Buffer;
    decrypt(data: Buffer): string;
}

type Listener = (token: string | null) => void;

export class Session {
    private current: string | null;
    private readonly listeners = new Set<Listener>();

    constructor(private readonly options: { file: string; cipher: Cipher }) {
        this.current = this.readFile();
    }

    get token(): string | null {
        return this.current;
    }

    /** A remembered session is still there after a restart; any other ends with the app. */
    save(token: string, { remember }: { remember: boolean }): void {
        this.deleteFile();
        this.change(token);
        if (!remember || !this.options.cipher.isAvailable()) return;
        try {
            this.writeFile(token);
        } catch (error) {
            // Signed in all the same, until the app closes.
            console.error("Couldn't remember the session:", error);
        }
    }

    clear(): void {
        this.deleteFile();
        this.change(null);
    }

    /** The server refused `token`. It may be an old one, answered after a new sign-in. */
    refused(token: string): void {
        if (token === this.current) this.clear();
    }

    onChange(listener: Listener): void {
        this.listeners.add(listener);
    }

    private change(token: string | null): void {
        if (token === this.current) return;
        this.current = token;
        for (const listener of this.listeners) listener(token);
    }

    private readFile(): string | null {
        try {
            return this.options.cipher.decrypt(readFileSync(this.options.file)) || null;
        } catch {
            // No file, or one from another computer or account: signed out.
            return null;
        }
    }

    private writeFile(token: string): void {
        const partial = `${this.options.file}.part`;
        writeFileSync(partial, this.options.cipher.encrypt(token), { mode: 0o600 });
        renameSync(partial, this.options.file);
    }

    private deleteFile(): void {
        try {
            rmSync(this.options.file, { force: true });
        } catch (error) {
            console.error("Couldn't delete the remembered session:", error);
        }
    }
}
