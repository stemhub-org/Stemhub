/** The production styles a producer can pick, grouped for the picker. Stored as these slugs. */
export const GENRE_GROUPS = [
    { label: "Électronique et dance", genres: ["breakbeat", "chicago-house", "club", "dance", "dancehall", "deep-house", "detroit-techno", "disco", "drum-and-bass", "dub", "dubstep", "edm", "electro", "electronic", "garage", "house", "idm", "minimal-techno", "post-dubstep", "progressive-house", "techno", "trance"] },
    { label: "Rock et metal", genres: ["alt-rock", "alternative", "black-metal", "death-metal", "emo", "goth", "grindcore", "grunge", "hard-rock", "hardcore", "hardstyle", "heavy-metal", "indie", "indie-pop", "industrial", "metal", "metal-misc", "metalcore", "psych-rock", "punk", "punk-rock", "rock", "rock-n-roll", "rockabilly"] },
    { label: "Pop", genres: ["cantopop", "j-idol", "j-pop", "k-pop", "mandopop", "pop", "pop-film", "power-pop", "synth-pop"] },
    { label: "Hip-hop et R&B", genres: ["afrobeat", "funk", "groove", "hip-hop", "r-n-b", "soul", "trip-hop"] },
    { label: "Acoustique et folk", genres: ["acoustic", "bluegrass", "folk", "guitar", "piano", "romance", "sad", "singer-songwriter", "songwriter"] },
    { label: "Latino et caraïbes", genres: ["bossanova", "brazil", "forro", "latin", "latino", "pagode", "reggae", "reggaeton", "salsa", "samba", "sertanejo", "ska", "tango"] },
    { label: "Musiques du monde", genres: ["british", "french", "german", "indian", "iranian", "j-dance", "j-rock", "malay", "philippines-opm", "spanish", "swedish", "turkish", "world-music"] },
    { label: "Autres et ambiances", genres: ["ambient", "anime", "children", "chill", "classical", "comedy", "country", "disney", "gospel", "happy", "holidays", "honky-tonk", "jazz", "kids", "movies", "mpb", "new-age", "new-release", "opera", "party", "rainy-day", "road-trip", "show-tunes", "sleep", "soundtracks", "study", "summer", "work-out"] }
];

// only the styles that have a French name; the others keep theirs
const FRENCH_NAMES: Record<string, string> = {
    electronic: "électronique",
    alternative: "alternatif",
    industrial: "industriel",
    guitar: "guitare",
    sad: "triste",
    "singer-songwriter": "auteur-interprète",
    songwriter: "auteur-compositeur",
    acoustic: "acoustique",
    brazil: "Brésil",
    british: "britannique",
    french: "français",
    german: "allemand",
    indian: "indien",
    iranian: "iranien",
    malay: "malais",
    spanish: "espagnol",
    swedish: "suédois",
    turkish: "turc",
    "world-music": "musiques du monde",
    children: "enfants",
    classical: "classique",
    comedy: "comédie",
    happy: "joyeux",
    holidays: "fêtes",
    kids: "jeune public",
    movies: "cinéma",
    "new-release": "nouveautés",
    opera: "opéra",
    party: "soirée",
    "rainy-day": "jour de pluie",
    "road-trip": "sur la route",
    "show-tunes": "comédie musicale",
    sleep: "sommeil",
    soundtracks: "bandes originales",
    study: "concentration",
    summer: "été",
    "work-out": "sport",
};

/** "deep-house" → "deep house", "classical" → "classique". */
export const genreLabel = (genre: string) => FRENCH_NAMES[genre] ?? genre.replace(/-/g, " ");
