// Afterglow. Four bars at 120 BPM, rendered once on first play.
// All tracks share one clock. Only their gains change between revisions.
const rate = 24000;
const tau = 2 * Math.PI;
const pitch = (n: number) => 440 * 2 ** ((n - 69) / 12);
const chords = [
    [50, 57, 60, 64, 65],
    [46, 53, 57, 60, 65],
    [41, 48, 55, 57, 64],
    [48, 55, 58, 62, 67],
];
function render(ctx: AudioContext, layer: number) {
    const buffer = ctx.createBuffer(1, rate * 8, rate);
    const out = buffer.getChannelData(0);
    function note(start: number, length: number, sample: (t: number) => number) {
        for (let i = 0; i < rate * length; i++) {
            const t = i / rate;
            out[(Math.round(start * rate) + i) % out.length] += sample(t) * Math.min(1, (length - t) * 24);
        }
    }
    let seed = 74;
    const noise = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 1073741824 - 1;
    };
    chords.forEach((notes, bar) => {
        const beat = bar * 2;
        if (layer === 0) {
            notes.forEach((m, i) => {
                const w = tau * pitch(m);
                note(
                    beat + i * 0.024,
                    2.8,
                    (t) =>
                        0.047 *
                        Math.min(1, t * 40) *
                        Math.exp(-1.35 * t) *
                        (Math.sin(w * t + 0.68 * Math.sin(2 * w * t) * Math.exp(-5 * t)) + 0.38 * Math.sin(w * 1.004 * t)),
                );
            });
        } else if (layer === 1) {
            const bass = tau * pitch(notes[0] - 12);
            for (let i = 0; i < 4; i++) {
                note(beat + i * 0.5, 0.42, (t) => 0.31 * Math.sin(315 * t + 31 * (1 - Math.exp(-34 * t))) * Math.exp(-10 * t));
                note(beat + i * 0.5 + 0.2, 0.28, (t) => 0.155 * Math.min(1, t * 50) * Math.sin(bass * t) * Math.exp(-4 * t));
                note(beat + i * 0.5 + 0.25, 0.13, (t) => noise() * 0.049 * Math.exp(-32 * t));
                if (i % 2) note(beat + i * 0.5, 0.19, (t) => (0.13 * noise() + 0.07 * Math.sin(1170 * t)) * Math.exp(-19 * t));
            }
        } else {
            [2, 4, 3, 1, 2].forEach((n, i) => {
                const w = tau * pitch(notes[n] + 12);
                for (let echo = 0; echo < 3; echo++)
                    note(
                        beat + [0, 0.375, 0.75, 1.25, 1.625][i] + echo * 0.375,
                        0.95,
                        (t) =>
                            0.068 *
                            0.34 ** echo *
                            Math.min(1, t * 120) *
                            Math.sin(w * t + 0.23 * Math.sin(3 * w * t)) *
                            Math.exp(-5.4 * t),
                    );
            });
        }
    });
    return buffer;
}
export function createMix() {
    const ctx = new AudioContext();
    const tracks = [0, 1, 2].map((i) => {
        const source = ctx.createBufferSource();
        source.buffer = render(ctx, i);
        source.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(ctx.destination);
        return { source, gain };
    });
    const start = ctx.currentTime + 0.02;
    tracks.forEach(({ source }) => source.start(start));
    return {
        setVersion(v: number) {
            tracks.forEach(({ gain }, i) => gain.gain.setTargetAtTime(i <= v ? 0.78 : 0, ctx.currentTime, 0.026));
        },
        beat: () => Math.exp(-9 * (Math.max(0, ctx.currentTime - start) % 0.5)),
        play: () => ctx.resume(),
        pause: () => ctx.suspend(),
        close: () => ctx.close(),
    };
}
