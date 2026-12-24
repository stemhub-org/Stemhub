import { describe, expect, it } from "vitest";
import type { AssetSummary } from "@/types/project";
import { playableType, soundFamily, soundParts, soundUrl } from "./sounds";

const asset = (path: string): AssetSummary => ({ id: "abc123:0", path, name: path, file_type: null, size_bytes: 1 });

describe("soundFamily", () => {
    it.each([
        ["Samples/Drums/kick_f.wav", "drums"],
        ["Samples/Vocals/lead_double.wav", "voice"],
        ["Samples/Keys/rhodes_take3.wav", "keys"],
        ["808_long.wav", "bass"],
        ["MIDI/bassline.mid", "midi"],
        ["field recording.wav", "other"],
    ])("reads %s as %s", (path, family) => {
        expect(soundFamily(asset(path))).toBe(family);
    });
});

describe("a sound's file", () => {
    it("splits its folder from its name", () => {
        expect(soundParts(asset("Samples/Drums/kick_f.wav"))).toEqual({ file: "kick_f.wav", folder: "Samples/Drums" });
        expect(soundParts(asset("kick.wav"))).toEqual({ file: "kick.wav", folder: "" });
    });

    it("is served under its content hash", () => {
        expect(soundUrl("p1", asset("kick.wav"))).toBe("/projects/p1/blobs/abc123");
    });

    it("plays in the browser only for audio", () => {
        expect(playableType(asset("a/Kick.WAV"))).toBe("audio/wav");
        expect(playableType(asset("a/bass.mid"))).toBeNull();
    });
});
