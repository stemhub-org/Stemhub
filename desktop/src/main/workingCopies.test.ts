import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkingCopies, type WorkingCopy } from "./workingCopies";

let folder: string;
let record: string;
beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "stemhub-copies-"));
    record = join(folder, "app", "working-copies.json");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const copy = (file: string, more: Partial<WorkingCopy> = {}): WorkingCopy => ({
    file,
    account: "aaaaaaaa-1111-4111-8111-111111111111",
    project_id: "11111111-1111-4111-8111-111111111111",
    branch_id: "22222222-2222-4222-8222-222222222222",
    version_id: null,
    sha256: null,
    approved_outside: [],
    ...more,
});

describe("WorkingCopies", () => {
    it("remembers what each file holds, after a restart too", async () => {
        const copies = await WorkingCopies.open(record);
        expect(copies.find("/me/Song.flp")).toBeNull();
        await copies.set(copy("/me/Song.flp"));
        await copies.set(copy("/me/Other.flp"));
        await copies.set(copy("/me/Song.flp", { sha256: "new" }));
        const reopened = await WorkingCopies.open(record);
        expect(reopened.list().map(({ file, sha256 }) => [file, sha256])).toEqual([["/me/Song.flp", "new"], ["/me/Other.flp", null]]);
        expect(readdirSync(join(folder, "app"))).toEqual(["working-copies.json"]);
    });

    it("knows a file however its path is written", async () => {
        const copies = await WorkingCopies.open(record);
        await copies.set(copy("/me/Caf\u00e9/Song.flp"));
        expect(copies.find("/me/x/../cafe\u0301/song.flp")?.file).toBe("/me/Caf\u00e9/Song.flp");
    });

    it("keeps the last 1000, and every change made at once", async () => {
        record = join(folder, "copies.json");
        const known = Array.from({ length: 995 }, (_, index) => copy(`/me/${995 - index}.flp`));
        writeFileSync(record, JSON.stringify({ format: 1, files: known }));
        const copies = await WorkingCopies.open(record);
        await Promise.all([996, 997, 998, 999, 1000, 1001].map((number) => copies.set(copy(`/me/${number}.flp`))));
        await copies.update((known) => ({ ...known, sha256: "x" }));
        const reopened = await WorkingCopies.open(record);
        expect(reopened.list()).toHaveLength(1000);
        expect(reopened.find("/me/1.flp")).toBeNull();
        expect(reopened.find("/me/1001.flp")?.sha256).toBe("x");
    });

    it("puts aside a record it can't read, and goes on if it can't write", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        record = join(folder, "copies.json");
        writeFileSync(record, "{cut");
        const copies = await WorkingCopies.open(record);
        expect(copies.list()).toEqual([]);
        expect(readFileSync(`${record}.unreadable`, "utf8")).toBe("{cut");
        await expect(WorkingCopies.open(folder)).rejects.toThrow("EISDIR");
        rmSync(folder, { recursive: true });
        writeFileSync(folder, "a file where the folder was");
        await copies.set(copy("/me/Song.flp"));
        expect(copies.find("/me/Song.flp")).not.toBeNull();
        expect(logged).toHaveBeenCalledTimes(2);
        logged.mockRestore();
    });
});
