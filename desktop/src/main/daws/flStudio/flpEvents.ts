// A .flp file: a 22-byte header, then events, each an id and its data.
// Same rules as backend/src/stemhub/daws/fl_studio/flp_events.py.
import { ProjectReadError } from "../daw";

export interface FlpEvent {
    id: number;
    /** Where the event is in the file: its id, its data, and the next event. */
    start: number;
    payloadStart: number;
    end: number;
}

const HEADER_BYTES = 22;
const DATA_LENGTH_OFFSET = 18;
/** Written before an id above 255. */
const LONG_ID = 0xac;
const MAX_LENGTH_BYTES = 5;
/** Far above any project (the largest seen has 20,000): a file made to fill the memory. */
const MAX_EVENTS = 1_000_000;

const unreadable = (why: string) => new ProjectReadError(`This FL Studio project can't be read: ${why}.`);

/** Every event of a project file, in order. */
export function readEvents(project: Uint8Array): FlpEvent[] {
    const bytes = viewOf(project);
    if (bytes.length < HEADER_BYTES || bytes.toString("latin1", 0, 4) !== "FLhd" || bytes.toString("latin1", 14, 18) !== "FLdt") {
        throw unreadable("it isn't an FL Studio project file");
    }
    if (bytes.readUInt32LE(4) !== 6) throw unreadable("its header is not one FL Studio writes");
    if (bytes.readUInt32LE(DATA_LENGTH_OFFSET) !== bytes.length - HEADER_BYTES) throw unreadable("the file is cut short or damaged");
    const events: FlpEvent[] = [];
    for (let position = HEADER_BYTES; position < bytes.length; ) {
        if (events.length === MAX_EVENTS) throw unreadable("it has too many events");
        const event = readEvent(bytes, position);
        events.push(event);
        position = event.end;
    }
    return events;
}

function readEvent(bytes: Buffer, start: number): FlpEvent {
    let id = bytes[start]!;
    let position = start + 1;
    if (id === LONG_ID) {
        if (position + 4 > bytes.length) throw unreadable("an event runs past the end of the file");
        id = bytes.readUInt32LE(position);
        if (id < 256) throw unreadable("an event has no valid id");
        position += 4;
    }
    let size = payloadSize(id);
    if (size === null) [size, position] = readLength(bytes, position);
    if (position + size > bytes.length) throw unreadable("an event runs past the end of the file");
    return { id, start, payloadStart: position, end: position + size };
}

/** null: the length is written before the data. */
function payloadSize(id: number): number | null {
    if (id < 64) return 1;
    if (id < 128) return 2;
    if (id < 192) return 4;
    if (id < 256) return null;
    // Above 255, the id's first 4 bits say it. FL reads no data for the other values.
    switch (id >>> 28) {
        case 0x0: return 1;
        case 0x4: return 2;
        case 0x8: return 4;
        case 0xc: return null;
        default: return 0;
    }
}

function readLength(bytes: Buffer, start: number): [length: number, next: number] {
    let length = 0;
    for (let index = 0; index < MAX_LENGTH_BYTES; index += 1) {
        const byte = bytes[start + index];
        if (byte === undefined) break;
        length += (byte & 0x7f) * 128 ** index;
        if (byte < 0x80) return [length, start + index + 1];
    }
    throw unreadable("an event has no valid length");
}

function writeLength(length: number): Buffer {
    const bytes: number[] = [];
    let rest = length;
    for (; rest >= 128; rest = Math.floor(rest / 128)) bytes.push((rest % 128) | 0x80);
    return Buffer.from([...bytes, rest]);
}

/**
 * The project with new data for some events, by their place in the list. Every
 * other byte is copied as it is. Only for events 192 to 255, whose length is written.
 */
export function replacePayloads(project: Uint8Array, payloads: ReadonlyMap<number, Uint8Array>): Uint8Array {
    if (payloads.size === 0) return project;
    const bytes = viewOf(project);
    const changed = Buffer.concat([
        bytes.subarray(0, HEADER_BYTES),
        ...readEvents(project).flatMap(({ id, start, end }, index) => {
            const payload = payloads.get(index);
            return payload ? [Buffer.from([id]), writeLength(payload.length), payload] : [bytes.subarray(start, end)];
        }),
    ]);
    changed.writeUInt32LE(changed.length - HEADER_BYTES, DATA_LENGTH_OFFSET);
    return changed;
}

/** The same memory, with Buffer's methods. */
export const viewOf = (bytes: Uint8Array): Buffer => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
