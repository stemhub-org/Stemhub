// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Session, type Cipher } from "./session";

const reversed = (text: string) => [...text].reverse().join("");
const cipher: Cipher = {
    isAvailable: () => true,
    encrypt: (text) => Buffer.from(reversed(text)),
    decrypt: (data) => reversed(data.toString()),
};

let folder: string;
let file: string;
beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "stemhub-session-"));
    file = join(folder, "session");
});
afterEach(() => rmSync(folder, { recursive: true }));

const open = (using: Cipher = cipher) => new Session({ file, cipher: using });

describe("Session", () => {
    it("is still there after a restart when remembered, and never readable on the disk", () => {
        open().save("tok-secret", { remember: true });
        expect(readFileSync(file, "utf8")).not.toContain("tok-secret");
        if (process.platform !== "win32") expect(statSync(file).mode & 0o777).toBe(0o600);
        expect(readdirSync(folder)).toEqual(["session"]);
        expect(open().token).toBe("tok-secret");
    });

    it("ends with the app otherwise, and replaces a remembered one", () => {
        const session = open();
        session.save("old", { remember: true });
        session.save("new", { remember: false });
        expect(session.token).toBe("new");
        expect(open().token).toBeNull();
    });

    it("is forgotten on sign-out", () => {
        const session = open();
        session.save("tok", { remember: true });
        session.clear();
        session.clear();
        expect(session.token).toBeNull();
        expect(open().token).toBeNull();
    });

    it("survives a late refusal of the previous sign-in", () => {
        const session = open();
        session.save("new", { remember: true });
        session.refused("old");
        expect(session.token).toBe("new");
        session.refused("new");
        expect(session.token).toBeNull();
    });

    it("isn't written down when the system can't encrypt it", () => {
        const session = open({ ...cipher, isAvailable: () => false });
        session.save("tok", { remember: true });
        expect(session.token).toBe("tok");
        expect(readdirSync(folder)).toEqual([]);
    });

    it("signs in all the same when the disk refuses the file", () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const session = new Session({ file: join(folder, "missing", "session"), cipher });
        session.save("tok", { remember: true });
        expect(session.token).toBe("tok");
        expect(logged).toHaveBeenCalledOnce();
    });

    it("starts signed out when the file can't be read back", () => {
        writeFileSync(file, "x");
        const broken = { ...cipher, decrypt: () => { throw new Error("other computer"); } };
        expect(open(broken).token).toBeNull();
    });

    it("tells the app's windows when it changes", () => {
        const session = open();
        const listener = vi.fn();
        session.onChange(listener);
        session.save("tok", { remember: false });
        session.save("tok", { remember: false });
        session.clear();
        session.clear();
        expect(listener.mock.calls).toEqual([["tok"], [null]]);
    });
});
