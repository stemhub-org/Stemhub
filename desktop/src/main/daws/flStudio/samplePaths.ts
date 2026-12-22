// The sample paths a project holds: in its channels, where they can be changed,
// and in its plugins' data, whose layout is each plugin's own.
import { readEvents, replacePayloads, viewOf, type FlpEvent } from "./flpEvents";

export interface SamplePath {
    id: string;
    /** As FL wrote it. */
    path: string;
    inPlugin: boolean;
}

const VERSION = 199;
const SAMPLE_PATH = 196;
const PLUGIN_DATA = 213;

/** What FL opens as a sample. */
const SAMPLE_EXTENSIONS = ["wav", "wv", "ds", "mp3", "ogg", "flac", "aiff", "aif", "m4a", "aac", "opus", "rx2", "rex", "syn", "speech"];

/**
 * A full path to a sample, from either system: FL's folders, a drive, the
 * network, or macOS's usual places. It doesn't stop at a folder named like a
 * sample ("loops.wav pack/").
 */
const PATH_IN_DATA = new RegExp(
    String.raw`(?:%FL\w{1,30}%|[A-Za-z]:|\\\\[\w.-]{1,63}|/(?:Users|Volumes|Applications|Library|private|var|tmp)(?=/))[\\/](?![\\/])[^\x00-\x1f\x7f"*<>|:]{1,400}?\.(?:${SAMPLE_EXTENSIONS.join("|")})(?![^\\/\x00-\x1f\x7f"*<>|:%]{0,255}[\\/])`,
    "gi",
);

export const isSample = (path: string): boolean => SAMPLE_EXTENSIONS.some((extension) => path.toLowerCase().endsWith(`.${extension}`));

/** A path's folders and name, whichever system wrote it. On macOS a name can have a "\\" in it. */
export const partsOf = (path: string): string[] => path.split(path.startsWith("/") ? "/" : /[\\/]/);
export const nameOf = (path: string): string => partsOf(path).at(-1)!;

/** The FL Studio version that saved the project, such as "26.1.7.5421". */
export function dawVersion(project: Uint8Array): string | null {
    return versionIn(project, readEvents(project));
}

function versionIn(project: Uint8Array, events: readonly FlpEvent[]): string | null {
    const event = events.find(({ id }) => id === VERSION);
    const text = event ? withoutEnd(viewOf(project).toString("latin1", event.payloadStart, event.end)) : "";
    return /^\d{1,9}(\.\d{1,9}){1,4}$/.test(text) ? text : null;
}

/** Each distinct path once, in the project's order. */
export function samplePathsIn(project: Uint8Array): SamplePath[] {
    const events = readEvents(project);
    const inChannels = channelPaths(project, events).map(({ path }) => path);
    const inPlugins = events.filter(({ id }) => id === PLUGIN_DATA).flatMap((event) => pathsInData(payloadOf(project, event)));
    return [...identified("s", inChannels, false), ...identified("p", inPlugins, true)];
}

/** The project with new paths, by id. `uncorrected`: the ids whose path can't be written. */
export function withSamplePaths(project: Uint8Array, paths: ReadonlyMap<string, string>): { project: Uint8Array; uncorrected: string[] } {
    const events = readEvents(project);
    const inChannels = channelPaths(project, events);
    const oldPathOf = new Map(identified("s", inChannels.map(({ path }) => path), false).map(({ id, path }) => [id, path]));
    const encode = isUnicode(versionIn(project, events)) ? encodeUnicode : encodeAscii;
    const payloads = new Map<number, Uint8Array>();
    const uncorrected: string[] = [];
    for (const [id, path] of paths) {
        const payload = oldPathOf.has(id) ? encode(path) : null;
        if (!payload) uncorrected.push(id);
        else for (const channel of inChannels) if (channel.path === oldPathOf.get(id)) payloads.set(channel.index, payload);
    }
    return { project: replacePayloads(project, payloads), uncorrected };
}

/** The channels' samples. Not listed: channels without one, and samples whose path FL lost
 * ("%FLStudioFactoryData%/", written when a project is saved while its sample is missing). */
function channelPaths(project: Uint8Array, events: readonly FlpEvent[]): { index: number; path: string }[] {
    const encoding = isUnicode(versionIn(project, events)) ? "utf-16le" : "windows-1252";
    return events.flatMap((event, index) => {
        if (event.id !== SAMPLE_PATH) return [];
        const path = withoutEnd(new TextDecoder(encoding).decode(payloadOf(project, event)));
        return nameOf(path) ? [{ index, path }] : [];
    });
}

/** Text is in the computer's own 8-bit encoding before FL 11.5. An unknown version is a recent one. */
function isUnicode(version: string | null): boolean {
    const [major = 0, minor = 0] = version?.split(".").map(Number) ?? [Infinity];
    return major > 11 || (major === 11 && minor >= 5);
}

const encodeUnicode = (path: string): Uint8Array => Buffer.from(`${path}\0`, "utf16le");
/** ASCII is the same in every 8-bit encoding; other characters depend on the computer. */
const encodeAscii = (path: string): Uint8Array | null => (/^[\x20-\x7e]*$/.test(path) ? Buffer.from(`${path}\0`, "latin1") : null);

/** Plugins write text in 8 or 16 bits, and a 16-bit text can start at any byte. */
function pathsInData(data: Buffer): string[] {
    const found = [data.toString("latin1"), data.toString("utf16le"), data.subarray(1).toString("utf16le")].flatMap((text, reading) =>
        [...text.matchAll(PATH_IN_DATA)].map((match) => ({
            path: reading === 0 ? decode8Bit(match[0]) : match[0],
            at: reading === 0 ? match.index : match.index * 2 + reading - 1,
        })),
    );
    return found.sort((a, b) => a.at - b.at).map(({ path }) => path);
}

function decode8Bit(latin1: string): string {
    const bytes = Buffer.from(latin1, "latin1");
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder("windows-1252").decode(bytes);
    }
}

const identified = (prefix: string, paths: readonly string[], inPlugin: boolean): SamplePath[] =>
    [...new Set(paths)].map((path, index) => ({ id: `${prefix}${index}`, path, inPlugin }));

/** Text without the zeros that end it. Not a regular expression: a long run of zeros would take it hours. */
function withoutEnd(text: string): string {
    let end = text.length;
    while (end > 0 && text[end - 1] === "\0") end -= 1;
    return text.slice(0, end);
}

const payloadOf = (project: Uint8Array, { payloadStart, end }: FlpEvent): Buffer => viewOf(project).subarray(payloadStart, end);
