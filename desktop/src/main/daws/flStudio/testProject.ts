// Small .flp files for tests, laid out as FL Studio writes them.

export interface TestEvent {
    id: number;
    payload: Uint8Array;
    /** Bytes of the length prefix, when longer than needed. */
    lengthWidth?: number;
}

export const utf16 = (text: string) => Buffer.from(`${text}\0`, "utf16le");
export const versionEvent = (version = "26.1.7.5421"): TestEvent => ({ id: 199, payload: Buffer.from(`${version}\0`, "latin1") });
export const sampleEvent = (path: string): TestEvent => ({ id: 196, payload: utf16(path) });
export const pluginEvent = (...parts: (string | Uint8Array)[]): TestEvent => ({
    id: 213,
    payload: Buffer.concat(parts.map((part) => (typeof part === "string" ? Buffer.from(part, "utf8") : part))),
});

export function flp(events: readonly TestEvent[]): Buffer {
    const body = Buffer.concat(events.flatMap(({ id, payload, lengthWidth }) => [
        id > 255 ? Buffer.from([0xac, id & 0xff, (id >>> 8) & 0xff, (id >>> 16) & 0xff, id >>> 24]) : Buffer.from([id]),
        (id >= 192 && id <= 255) || id >>> 28 === 0xc ? lengthPrefix(payload.length, lengthWidth) : Buffer.alloc(0),
        payload,
    ]));
    const header = Buffer.alloc(22);
    header.write("FLhd", 0, "latin1");
    header.writeUInt32LE(6, 4);
    header.writeUInt16LE(events.filter(({ id }) => id === 64).length, 10);
    header.writeUInt16LE(96, 12);
    header.write("FLdt", 14, "latin1");
    header.writeUInt32LE(body.length, 18);
    return Buffer.concat([header, body]);
}

/** An ordinary project: a version, one channel per sample, and events of every size. */
export const projectWith = (...samples: string[]): Buffer =>
    flp([
        versionEvent(),
        ...samples.flatMap((path, index) => [{ id: 64, payload: Buffer.from([index, 0]) }, sampleEvent(path), { id: 20, payload: Buffer.from([1]) }]),
        { id: 0xc0000101, payload: utf16("FL Studio 26.1.7.5421") },
        { id: 0x100, payload: Buffer.from([0]) },
        { id: 156, payload: Buffer.from([1, 2, 3, 4]) },
    ]);

function lengthPrefix(length: number, width = 1): Buffer {
    const bytes: number[] = [];
    for (let rest = length; bytes.length < width || rest > 0; rest = Math.floor(rest / 128)) bytes.push((rest % 128) | 0x80);
    bytes[bytes.length - 1]! &= 0x7f;
    return Buffer.from(bytes);
}
