import { describe, expect, it } from "vitest";
import { peaksOf } from "./waveform";

describe("peaksOf", () => {
    it("keeps the loudest sample of each slice, scaled so the loudest is 1", () => {
        const samples = new Float32Array([0.1, -0.4, 0.2, 0.2, -0.8, 0.1]);

        expect(peaksOf(samples, 3)).toEqual([0.5, 0.25, 1]);
    });

    it("stays flat on silence", () => {
        expect(peaksOf(new Float32Array(8), 4)).toEqual([0, 0, 0, 0]);
    });
});
