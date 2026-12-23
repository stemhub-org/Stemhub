import type { AssetSummary } from "@/types/project";

export type SoundFamily = "drums" | "bass" | "keys" | "voice" | "midi" | "other";

export const SOUND_FAMILIES: readonly { value: SoundFamily; label: string }[] = [
    { value: "drums", label: "Batterie" },
    { value: "bass", label: "Basse" },
    { value: "keys", label: "Claviers" },
    { value: "voice", label: "Voix" },
    { value: "midi", label: "MIDI" },
    { value: "other", label: "Autres sons" },
];

// Read in this order: "Vocals/lead_double.wav" is a voice before being a lead.
const CLUES: readonly [SoundFamily, RegExp][] = [
    ["voice", /vocal|vox|voice|voix|choir|chant|adlib|acapella/],
    ["drums", /drum|batterie|kick|snare|clap|hat|perc|cymbal|crash|ride|\btom|shaker|break/],
    ["bass", /bass|basse|\b808|\bsub\b/],
    ["keys", /key|clavier|piano|rhodes|synth|\bpad|organ|orgue|pluck|\blead|chord|accord/],
];

/** What kind of sound a file is, guessed from its folder and name: the project file doesn't say. */
export function soundFamily(asset: AssetSummary): SoundFamily {
    const path = (asset.path || asset.name).toLowerCase().replace(/_/g, " ");
    if (/\.midi?$/.test(path) || /^midi?$/i.test(asset.file_type ?? "")) return "midi";
    return CLUES.find(([, clue]) => clue.test(path))?.[0] ?? "other";
}

/** The file's own name and its folder, from its path in the project. */
export function soundParts(asset: AssetSummary): { file: string; folder: string } {
    const cut = asset.path.lastIndexOf("/");
    return { file: asset.path.slice(cut + 1) || asset.name, folder: cut > 0 ? asset.path.slice(0, cut) : "" };
}

/** Where the file's bytes are: the asset's id is "{sha256}:{index}". */
export function soundUrl(projectId: string, asset: AssetSummary): string {
    return `/projects/${projectId}/blobs/${asset.id.split(":")[0]}`;
}

const MEDIA_TYPES: Record<string, string> = {
    wav: "audio/wav",
    mp3: "audio/mpeg",
    ogg: "audio/ogg",
    flac: "audio/flac",
    aif: "audio/aiff",
    aiff: "audio/aiff",
    m4a: "audio/mp4",
};

/** The type a browser needs to play the file; null for one it can't play, such as MIDI. */
export function playableType(asset: AssetSummary): string | null {
    const extension = (asset.path || asset.name).split(".").pop()?.toLowerCase() ?? "";
    return MEDIA_TYPES[extension] ?? null;
}
