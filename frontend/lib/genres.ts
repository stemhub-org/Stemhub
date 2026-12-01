/** The production styles a producer can pick, grouped for the picker. Stored as these slugs. */
export const GENRE_GROUPS = [
    { label: "Electronic & Dance", genres: ["breakbeat", "chicago-house", "club", "dance", "dancehall", "deep-house", "detroit-techno", "disco", "drum-and-bass", "dub", "dubstep", "edm", "electro", "electronic", "garage", "house", "idm", "minimal-techno", "post-dubstep", "progressive-house", "techno", "trance"] },
    { label: "Rock & Metal", genres: ["alt-rock", "alternative", "black-metal", "death-metal", "emo", "goth", "grindcore", "grunge", "hard-rock", "hardcore", "hardstyle", "heavy-metal", "indie", "indie-pop", "industrial", "metal", "metal-misc", "metalcore", "psych-rock", "punk", "punk-rock", "rock", "rock-n-roll", "rockabilly"] },
    { label: "Pop", genres: ["cantopop", "j-idol", "j-pop", "k-pop", "mandopop", "pop", "pop-film", "power-pop", "synth-pop"] },
    { label: "Hip-Hop & R&B", genres: ["afrobeat", "funk", "groove", "hip-hop", "r-n-b", "soul", "trip-hop"] },
    { label: "Acoustic & Folk", genres: ["acoustic", "bluegrass", "folk", "guitar", "piano", "romance", "sad", "singer-songwriter", "songwriter"] },
    { label: "Latin & Caribbean", genres: ["bossanova", "brazil", "forro", "latin", "latino", "pagode", "reggae", "reggaeton", "salsa", "samba", "sertanejo", "ska", "tango"] },
    { label: "World & Regional", genres: ["british", "french", "german", "indian", "iranian", "j-dance", "j-rock", "malay", "philippines-opm", "spanish", "swedish", "turkish", "world-music"] },
    { label: "Other & Moods", genres: ["ambient", "anime", "children", "chill", "classical", "comedy", "country", "disney", "gospel", "happy", "holidays", "honky-tonk", "jazz", "kids", "movies", "mpb", "new-age", "new-release", "opera", "party", "rainy-day", "road-trip", "show-tunes", "sleep", "soundtracks", "study", "summer", "work-out"] }
];

/** "deep-house" → "deep house". */
export const genreLabel = (genre: string) => genre.replace(/-/g, " ");
