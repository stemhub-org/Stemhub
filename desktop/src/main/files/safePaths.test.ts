import { describe, expect, it } from "vitest";
import { manifestPathSchema } from "./manifest";
import { SafePaths } from "./safePaths";

const place = (...paths: string[]) => {
    const taken = new SafePaths();
    return paths.map((path) => taken.add(path));
};

describe("SafePaths", () => {
    it("keeps ordinary paths, with accents written one way", () => {
        expect(place("Samples/kick.wav", "é ö/.x.wav".normalize("NFD"))).toEqual(["Samples/kick.wav", "é ö/.x.wav".normalize("NFC")]);
    });

    it.each([
        ["what?.wav", "what_.wav"],
        ['a:b<c>"d|e*f\\g\u0001.wav', "a_b_c__d_e_f_g_.wav"],
        ["Drums./kick.wav", "Drums_/kick.wav"],
        ["Drums /kick.wav", "Drums_/kick.wav"],
        ["CON.wav", "_CON.wav"],
        ["com¹/lpt1 .x.wav", "_com¹/_lpt1 .x.wav"],
    ])("renames what Windows refuses: %s", (path, expected) => {
        expect(place(path)).toEqual([expected]);
        expect(manifestPathSchema.safeParse(expected).success).toBe(true);
    });

    it("never gives a path twice, whatever the case or accents", () => {
        expect(place("a/kick.wav", "a/KICK.wav", "a/kick.wav", "a/kick 2.wav")).toEqual(["a/kick.wav", "a/KICK 2.wav", "a/kick 3.wav", "a/kick 2 2.wav"]);
        expect(place("é.wav".normalize("NFC"), "É.wav".normalize("NFD"))).toEqual(["é.wav", "É 2.wav"]);
        expect(place("straße.wav", "STRASSE.wav")).toEqual(["straße.wav", "STRASSE 2.wav"]);
    });

    it("never makes a file of a folder, nor a folder of a file", () => {
        expect(place("a.wav/b.wav", "a.wav")).toEqual(["a.wav/b.wav", "a 2.wav"]);
        expect(place("a.wav", "a.wav/b.wav")).toEqual(["a.wav", "a.wav 2/b.wav"]);
    });

    it("shortens what is too long, and keeps the kind of file", () => {
        const [name, same, deep] = place(`${"n".repeat(300)}.wav`, `${"n".repeat(300)}.wav`, `${"folder/".repeat(50)}kick.wav`);
        for (const path of [name!, same!, deep!]) {
            expect(manifestPathSchema.safeParse(path).success).toBe(true);
            expect(path.endsWith(".wav")).toBe(true);
        }
        expect(same).not.toBe(name);
        expect(deep).toBe("Samples/Collected/kick.wav");
    });
});
