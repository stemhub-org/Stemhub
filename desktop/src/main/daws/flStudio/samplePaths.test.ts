import { describe, expect, it } from "vitest";
import { dawVersion, samplePathsIn, withSamplePaths } from "./samplePaths";
import { flp, pluginEvent, projectWith, sampleEvent, utf16, versionEvent } from "./testProject";

const paths = (project: Uint8Array) => samplePathsIn(project).map(({ id, path }) => [id, path]);

describe("samplePathsIn", () => {
    it("lists each sample once, in the project's order", () => {
        expect(paths(projectWith("/a/kick.wav", "D:\\b\\é.wav", "/a/kick.wav"))).toEqual([["s0", "/a/kick.wav"], ["s1", "D:\\b\\é.wav"]]);
    });

    it("leaves out channels without a sample, and samples whose path FL already lost", () => {
        expect(paths(projectWith("", "%FLStudioFactoryData%/", "/a/kick.wav"))).toEqual([["s0", "/a/kick.wav"]]);
    });

    it("reads the text of projects older than FL 11.5", () => {
        const project = flp([versionEvent("10.0.9"), { id: 196, payload: Buffer.from("C:\\caf\xe9.wav\0", "latin1") }]);
        expect(paths(project)).toEqual([["s0", "C:\\café.wav"]]);
    });

    it("finds the samples plugins use, however they write them", () => {
        const project = flp([
            versionEvent(),
            pluginEvent(Buffer.from([1, 0, 0, 0]), utf16("%FLStudioUserData%\\Kits\\snare #1.wav"), utf16("/Users/me/Kits/hat.wv")),
            pluginEvent(Buffer.from([9]), utf16("C:\\Kits\\odd offset.ogg")),
            pluginEvent(Buffer.from([0, 0x3e]), "D:\\Loops\\break.flac", Buffer.from([4, 0]), "/Volumes/Été/pad.aiff", Buffer.from([0])),
            pluginEvent("/Users/me/Kits/hat.wv\0", "\\\\NAS\\Kits\\tom.wav\0"),
        ]);
        expect(samplePathsIn(project)).toEqual([
            { id: "p0", path: "%FLStudioUserData%\\Kits\\snare #1.wav", inPlugin: true },
            { id: "p1", path: "/Users/me/Kits/hat.wv", inPlugin: true },
            { id: "p2", path: "C:\\Kits\\odd offset.ogg", inPlugin: true },
            { id: "p3", path: "D:\\Loops\\break.flac", inPlugin: true },
            { id: "p4", path: "/Volumes/Été/pad.aiff", inPlugin: true },
            { id: "p5", path: "\\\\NAS\\Kits\\tom.wav", inPlugin: true },
        ]);
    });

    it("isn't misled by a folder named like a sample", () => {
        const names = ["C:\\Kits\\Vol.synths\\kick.wav", "C:\\Kits\\loops.wav pack\\kick.wav", "/Users/me/My.Rex Loops/a.wav"];
        const project = flp([versionEvent(), ...names.map((name) => pluginEvent(`${name}\0`))]);
        expect(paths(project).map(([, path]) => path)).toEqual(names);
        // Two paths side by side stay two paths.
        const joined = flp([versionEvent(), pluginEvent("C:\\a.wavE%FLStudioUserData%\\b.wav\0")]);
        expect(paths(joined).map(([, path]) => path)).toEqual(["C:\\a.wav", "%FLStudioUserData%\\b.wav"]);
    });

    it("isn't slowed down by a project made to be slow", () => {
        const zeros = Buffer.concat([Buffer.alloc(400_000), Buffer.from("a\0")]);
        const starts = Buffer.from("/tmp/.wav %FLa%\\C:\\".repeat(20_000));
        const project = flp([{ id: 199, payload: zeros }, { id: 196, payload: zeros }, { id: 213, payload: zeros }, { id: 213, payload: starts }]);
        const start = performance.now();
        samplePathsIn(project);
        expect(performance.now() - start).toBeLessThan(2000);
    });

    it("doesn't take other plugin data for a path", () => {
        const project = flp([versionEvent(), pluginEvent("AmbientNoise_01.wav\0", "http://a.b/c.wav\0", "/Users/me/notes.txt\0", Buffer.alloc(5000, 0x2f))]);
        expect(samplePathsIn(project)).toEqual([]);
    });
});

describe("withSamplePaths", () => {
    it("changes every channel that uses the sample", () => {
        const { project, uncorrected } = withSamplePaths(projectWith("/a/kick.wav", "/a/hat.wav", "/a/kick.wav"), new Map([["s0", "/new/kick 2.wav"]]));
        expect(Buffer.from(project)).toEqual(projectWith("/new/kick 2.wav", "/a/hat.wav", "/new/kick 2.wav"));
        expect(uncorrected).toEqual([]);
    });

    it("says which paths it can't write: those inside plugins, and accents in old projects", () => {
        const old = flp([versionEvent("10.0.9"), { id: 196, payload: Buffer.from("C:\\a.wav\0", "latin1") }, { id: 196, payload: Buffer.from("C:\\b.wav\0", "latin1") }, pluginEvent("C:\\c.wav\0")]);
        const { project, uncorrected } = withSamplePaths(old, new Map([["s0", "/été/a.wav"], ["s1", "/ete/b.wav"], ["p0", "/ete/c.wav"]]));
        expect(paths(project)).toEqual([["s0", "C:\\a.wav"], ["s1", "/ete/b.wav"], ["p0", "C:\\c.wav"]]);
        expect(uncorrected).toEqual(["s0", "p0"]);
    });
});

describe("dawVersion", () => {
    it("is the version the project was saved with, when it can be read", () => {
        expect(dawVersion(projectWith())).toBe("26.1.7.5421");
        expect(dawVersion(flp([]))).toBeNull();
        expect(dawVersion(flp([versionEvent("not a version")]))).toBeNull();
    });
});
