import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ProjectReadError } from "../daw";
import { readEvents, replacePayloads } from "./flpEvents";
import { flp, projectWith, sampleEvent, utf16, versionEvent } from "./testProject";

const CORPUS = join(__dirname, "../../../../../backend/tests/fixtures/parser_corpus/assets/fl_studio");
const corpusFile = (name: string) => readFileSync(join(CORPUS, name));

describe("readEvents", () => {
    it("reads events of every size, with their place in the file", () => {
        const project = projectWith("/a/kick.wav");
        const events = readEvents(project);
        expect(events.map(({ id }) => id)).toEqual([199, 64, 196, 20, 0xc0000101, 0x100, 156]);
        const sample = events[2]!;
        expect(project.subarray(sample.payloadStart, sample.end)).toEqual(utf16("/a/kick.wav"));
        expect(events.at(-1)!.end).toBe(project.length);
    });

    it.each(["FL 20.8.4.flp", "modern/fl-24-2.flp", "modern/fl-25-2.flp", "patterns/multi-channel.flp"])("reads %s to its last byte", (name) => {
        const project = corpusFile(name);
        const events = readEvents(project);
        expect(events.at(-1)!.end).toBe(project.length);
        expect(events.some(({ id }) => id === 199)).toBe(true);
    });

    it("refuses files that are cut short or aren't FL Studio's", () => {
        const project = projectWith("/a/kick.wav");
        const broken = [Buffer.alloc(0), Buffer.from("RIFF"), project.subarray(0, 30), Buffer.concat([project, Buffer.from([0])]), corpusFile("corrupted/invalid-data-magic.flp"), corpusFile("corrupted/invalid-header-magic.flp")];
        for (const bytes of broken) expect(() => readEvents(bytes)).toThrow(ProjectReadError);
    });

    it("refuses an event that runs past the end, or a length that never ends", () => {
        const withBody = (body: number[]) => {
            const file = Buffer.concat([flp([]), Buffer.from(body)]);
            file.writeUInt32LE(body.length, 18);
            return file;
        };
        for (const body of [[196, 200], [196, 10, 1], [130, 1], [0xac, 1], [0xac, 196, 0, 0, 0, 0], [196, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]]) {
            expect(() => readEvents(withBody(body))).toThrow(ProjectReadError);
        }
    });

    it("refuses another header, and more events than any project has", () => {
        const header = projectWith("/a/kick.wav");
        header.writeUInt32LE(7, 4);
        expect(() => readEvents(header)).toThrow(ProjectReadError);
        const endless = Buffer.concat([flp([]), Buffer.alloc(2_000_002)]);
        endless.writeUInt32LE(2_000_002, 18);
        expect(() => readEvents(endless)).toThrow("too many");
    });

    it("has a corpus to read", () => {
        expect(readdirSync(CORPUS).length).toBeGreaterThan(3);
    });
});

describe("replacePayloads", () => {
    it("changes only the events named, and the file's length", () => {
        const project = projectWith("/a/kick.wav", "/a/snare.wav");
        const longer = `/a/${"long ".repeat(60)}/kick.wav`;
        const changed = replacePayloads(project, new Map([[2, utf16(longer)]]));
        expect(Buffer.from(changed)).toEqual(projectWith(longer, "/a/snare.wav"));
    });

    it("gives the same bytes back when nothing changes, even with a length written longer than needed", () => {
        const project = flp([versionEvent(), { ...sampleEvent("/a/kick.wav"), lengthWidth: 3 }]);
        expect(Buffer.from(replacePayloads(project, new Map()))).toEqual(project);
    });
});
