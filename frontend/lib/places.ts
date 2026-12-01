/** A place suggested for the profile's location field. */
export interface PlaceSuggestion {
    place_id: number;
    display_name: string;
    /** "Paris, France": the city and its country, what the profile shows */
    short_name: string;
}

type Address = { city?: string; town?: string; village?: string; municipality?: string; country?: string };
/** A place as Nominatim sends it, with `addressdetails=1`. */
type RawPlace = { place_id: number; display_name: string; address?: Address };

const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
const MIN_QUERY_LENGTH = 3;
const MAX_RESULTS = 5;

function isPlaceSuggestion(value: unknown): value is RawPlace {
    return (
        typeof value === "object" &&
        value !== null &&
        "place_id" in value &&
        typeof value.place_id === "number" &&
        "display_name" in value &&
        typeof value.display_name === "string"
    );
}

/**
 * Looks up places on OpenStreetMap's Nominatim (1 request per second, so debounce
 * the calls). Never throws: a failure means no suggestions. No custom headers, so
 * browsers don't send a CORS preflight.
 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) return [];

    const url = new URL(NOMINATIM_SEARCH_URL);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    // cities, towns and villages only, never a district or a street, and names in English like the app
    url.searchParams.set("featureType", "city");
    url.searchParams.set("accept-language", "en");
    url.searchParams.set("limit", String(MAX_RESULTS));
    url.searchParams.set("q", trimmed);

    try {
        const res = await fetch(url, { signal });
        if (!res.ok) return [];
        const body: unknown = await res.json();
        if (!Array.isArray(body)) return [];
        const places = body.filter(isPlaceSuggestion).map((place) => ({
            place_id: place.place_id,
            display_name: place.display_name,
            short_name: shortNameOf(place),
        }));
        // two results can name the same city and country: keep the first
        return places.filter((place, index) => places.findIndex((other) => other.short_name === place.short_name) === index);
    } catch {
        return [];
    }
}


/** "Paris, Île-de-France, France" → "Paris, France", from the address Nominatim sends along. */
function shortNameOf(place: RawPlace): string {
    const address = place.address ?? {};
    const parts = place.display_name.split(",").map((part) => part.trim());
    const name = address.city ?? address.town ?? address.village ?? address.municipality ?? parts[0];
    // OpenStreetMap files some capitals under their metro area ("Greater London", "City of London")
    const city = name.replace(/^(Greater|City of)\s+/i, "");
    const country = address.country ?? parts[parts.length - 1];
    return city === country ? city : `${city}, ${country}`;
}

/**
 * Adds the country to a bare city ("Paris" → "Paris, France"), using the best match. Anything with a
 * comma is taken as already complete, and an unknown place is kept as typed.
 */
export async function withCountry(location: string): Promise<string> {
    const trimmed = location.trim();
    if (!trimmed || trimmed.includes(",")) return trimmed;
    const [best] = await searchPlaces(trimmed);
    return best?.short_name ?? trimmed;
}
