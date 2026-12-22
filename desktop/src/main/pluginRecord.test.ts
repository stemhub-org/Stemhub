// @vitest-environment node
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "./api/schemas";
import { importPluginRecord, pluginRecordFile } from "./pluginRecord";
import { WorkingCopies } from "./workingCopies";

const ME = randomUUID();
const MINE = randomUUID();
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

let root: string;
let record: string;
let workingCopies: WorkingCopies;
const listProjects = vi.fn(async () => [{ id: MINE }] as Project[]);
const run = () => importPluginRecord({ record, workingCopies, signedIn: async () => ({ account: ME, api: { listProjects } }) });
/** A project file, and what the plugin wrote about it when it saved it. */
const saved = (name: string, more = {}) => {
    const file = join(root, name);
    writeFileSync(file, name);
    const { size, mtimeMs } = statSync(file);
    return { file, project_id: MINE, branch_id: randomUUID(), version_id: randomUUID(), size_bytes: size, modified_ms: Math.floor(mtimeMs), ...more };
};
const write = (...files: unknown[]) => writeFileSync(record, JSON.stringify({ files }));

beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "stemhub-plugin-"));
    record = join(root, "plugin.json");
    workingCopies = await WorkingCopies.open(join(root, "working-copies.json"));
    listProjects.mockClear();
});
afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
});

describe("importPluginRecord", () => {
    it("knows which version each file holds, and which changed since", async () => {
        const [same, resized, touched, gone] = [saved("same.flp"), saved("resized.flp"), saved("touched.flp"), saved("gone.flp")];
        writeFileSync(resized.file, "longer than before");
        utimesSync(touched.file, new Date(), new Date(2020, 0, 1));
        rmSync(gone.file);
        write(same, resized, touched, gone);
        const before = readFileSync(record, "utf8");
        await run();
        const { project_id, branch_id, version_id, file } = same;
        expect(workingCopies.find(file)).toEqual({ file, account: ME, project_id, branch_id, version_id, sha256: sha256("same.flp"), approved_outside: [] });
        expect([resized, touched, gone].map((entry) => workingCopies.find(entry.file))).toMatchObject([{ sha256: null }, { sha256: null }, { version_id: gone.version_id, sha256: null }]);
        expect(readFileSync(record, "utf8")).toBe(before);
    });

    it("leaves what the app recorded, and other people's projects", async () => {
        const known = saved("known.flp");
        const theirs = saved("theirs.flp", { project_id: randomUUID() });
        write(known, theirs, saved("new.flp"));
        const own = { file: known.file, account: ME, project_id: MINE, branch_id: randomUUID(), version_id: null, sha256: null, approved_outside: [] };
        await workingCopies.set(own);
        await run();
        expect(workingCopies.find(known.file)).toEqual(own);
        expect(workingCopies.find(theirs.file)).toBeNull();
        expect(workingCopies.list().map(({ file }) => file)).toEqual([known.file, join(root, "new.flp")]);
    });

    it("asks the server nothing without a record, or once everything is known", async () => {
        await run();
        write(saved("a.flp"));
        await run();
        await run();
        expect(listProjects).toHaveBeenCalledOnce();
    });

    it.runIf(process.platform === "darwin")("isn't off by a millisecond", async () => {
        const entry = saved("late.flp", { modified_ms: 1_600_000_000_999 });
        execFileSync("python3", ["-c", "import os,sys; os.utime(sys.argv[1], ns=(1600000000999999999,)*2)", entry.file]);
        expect(statSync(entry.file).mtimeMs).toBe(1_600_000_001_000);
        write(entry);
        await run();
        expect(workingCopies.find(entry.file)?.sha256).toBe(sha256("late.flp"));
    });

    it("skips the entries it can't read, and says so", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const good = saved("good.flp");
        write({ file: "relative.flp" }, null, { ...good, version_id: "" }, good);
        await run();
        expect(workingCopies.list().map(({ file }) => file)).toEqual([good.file]);
        expect(logged).toHaveBeenCalledExactlyOnceWith("3 of the plugin's working copies can't be read.");
        writeFileSync(record, "{cut");
        await expect(run()).rejects.toThrow(SyntaxError);
    });
});

describe("pluginRecordFile", () => {
    it("is where the plugin writes it on each system", () => {
        expect(pluginRecordFile("darwin", "/me/Library/Application Support", {})).toBe(join("/me/Library/Application Support", "Stemhub", "working-copies.json"));
        expect(pluginRecordFile("win32", "/me/AppData/Roaming", { LOCALAPPDATA: "/elsewhere/Local" })).toBe(join("/elsewhere/Local", "Stemhub", "working-copies.json"));
        expect(pluginRecordFile("win32", "/me/AppData/Roaming", {})).toBe(join("/me/AppData/Local", "Stemhub", "working-copies.json"));
    });
});
