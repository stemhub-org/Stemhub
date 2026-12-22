import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DAWS, dawFor, openProject, projectExtensions } from ".";

const MAIN = join(__dirname, "..");
const BACKEND_DAWS = join(__dirname, "../../../../backend/src/stemhub/daws");

describe("the DAWs", () => {
    it("are told apart by their project files", () => {
        expect(dawFor("/a/Song.flp")?.name).toBe("FL Studio");
        expect(dawFor("C:\\a\\SONG.FLP")?.name).toBe("FL Studio");
        expect(dawFor("/a/Song.als")?.name).toBe("Ableton Live");
        for (const other of ["/a/Song.wav", "/a/flp", "/a/.flp", "/a/._Song.flp"]) expect(dawFor(other)).toBeNull();
        expect(projectExtensions()).toEqual([".flp", ".als"]);
    });

    it("have the backend's names", () => {
        const backend = ["fl_studio/__init__.py", "ableton_live.py"].map((file) => readFileSync(join(BACKEND_DAWS, file), "utf8")).join();
        for (const { name } of DAWS) expect(backend).toContain(`name="${name}"`);
    });

    it("say where projects usually are, and which folders they fill by themselves", () => {
        const flStudio = dawFor("Song.flp")!;
        expect(flStudio.defaultFolders("/me/Documents")).toEqual([join("/me/Documents", "Image-Line", "FL Studio", "Projects")]);
        expect(flStudio.backupFolders).toEqual(["backup"]);
        expect(dawFor("Song.als")!.samples).toBeNull();
    });

    it("are named nowhere else in the app core", () => {
        const files = readdirSync(MAIN, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith(`daws${sep}`));
        expect(files.length).toBeGreaterThan(5);
        const naming = files.filter((file) => /fl.?studio|ableton|\.flp|\.als\b|image-line/i.test(readFileSync(join(MAIN, file), "utf8")));
        expect(naming.map((file) => relative(".", file))).toEqual([]);
    });
});

describe("openProject", () => {
    it("opens a project file in its DAW", async () => {
        const openPath = vi.fn(async () => "");
        await openProject("/a/Song.flp", openPath);
        expect(openPath).toHaveBeenCalledWith("/a/Song.flp");
    });

    it("says what to do when the DAW doesn't open", async () => {
        await expect(openProject("/a/Song.flp", async () => "No application")).rejects.toThrow(/FL Studio.*installed/);
    });

    it("opens nothing else", async () => {
        const openPath = vi.fn(async () => "");
        await expect(openProject("/a/setup.command", openPath)).rejects.toThrow("not a project");
        expect(openPath).not.toHaveBeenCalled();
    });
});
