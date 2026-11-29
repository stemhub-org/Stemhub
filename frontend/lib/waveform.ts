/** Loudness of each slice of the samples, from 0 to 1, the loudest slice being 1. */
export function peaksOf(samples: Float32Array, bars: number): number[] {
    const size = Math.max(1, Math.floor(samples.length / bars));
    const peaks = Array.from({ length: bars }, (_, bar) => {
        let max = 0;
        for (let i = bar * size; i < Math.min((bar + 1) * size, samples.length); i++) {
            max = Math.max(max, Math.abs(samples[i]));
        }
        return max;
    });
    const loudest = Math.max(...peaks);
    return loudest > 0 ? peaks.map((peak) => peak / loudest) : peaks;
}

/** Decodes an audio file in the browser and returns its waveform. Null when the browser can't decode it. */
export async function waveformOf(audio: Blob, bars: number): Promise<number[] | null> {
    const AudioContextClass = typeof window === "undefined" ? undefined : window.AudioContext;
    if (!AudioContextClass) return null;
    const context = new AudioContextClass();
    try {
        const buffer = await context.decodeAudioData(await audio.arrayBuffer());
        return peaksOf(buffer.getChannelData(0), bars);
    } catch {
        return null;
    } finally {
        void context.close();
    }
}
