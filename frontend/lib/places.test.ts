import { describe, expect, it, vi } from "vitest";
import { searchPlaces, withCountry } from "./places";

describe("searchPlaces", () => {
    it("asks Nominatim for five places matching the query", async () => {
        const fetchMock = vi.fn<(url: URL) => Promise<Response>>(async () =>
            new Response(JSON.stringify([{ place_id: 1, display_name: "Paris, France", lat: "48.8" }])),
        );
        vi.stubGlobal("fetch", fetchMock);

        const places = await searchPlaces("Paris & co");

        expect(places).toEqual([{ place_id: 1, display_name: "Paris, France", short_name: "Paris, France" }]);
        const url = new URL(String(fetchMock.mock.calls[0][0]));
        expect(url.origin).toBe("https://nominatim.openstreetmap.org");
        expect(url.searchParams.get("q")).toBe("Paris & co");
        expect(url.searchParams.get("limit")).toBe("5");
        expect(url.searchParams.get("format")).toBe("json");
        expect(url.searchParams.get("featureType")).toBe("city");
        expect(url.searchParams.get("accept-language")).toBe("en");
    });

    it("skips queries shorter than three characters", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        expect(await searchPlaces("Pa")).toEqual([]);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("returns no places when the service fails or answers garbage", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response("rate limited", { status: 429 })));
        expect(await searchPlaces("Paris")).toEqual([]);

        vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "nope" }))));
        expect(await searchPlaces("Paris")).toEqual([]);

        vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
        expect(await searchPlaces("Paris")).toEqual([]);
    });

    it("keeps only the city and the country", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () =>
                new Response(
                    JSON.stringify([
                        {
                            place_id: 2,
                            display_name: "Paris, Île-de-France, France métropolitaine, France",
                            address: { city: "Paris", state: "Île-de-France", country: "France" },
                        },
                    ]),
                ),
            ),
        );

        expect((await searchPlaces("Paris"))[0].short_name).toBe("Paris, France");
        expect(await withCountry("Paris")).toBe("Paris, France");
        expect(await withCountry("Lyon, France")).toBe("Lyon, France");
    });

    it("names London as London, once, whatever OpenStreetMap calls its area", async () => {
        const london = (place_id: number, city: string, country: string) => ({
            place_id,
            display_name: `${city}, ${country}`,
            address: { city, country },
        });
        vi.stubGlobal(
            "fetch",
            vi.fn(async () =>
                new Response(
                    JSON.stringify([
                        london(1, "Greater London", "United Kingdom"),
                        london(2, "City of London", "United Kingdom"),
                        london(3, "London", "Canada"),
                    ]),
                ),
            ),
        );

        const names = (await searchPlaces("London")).map((place) => place.short_name);

        expect(names).toEqual(["London, United Kingdom", "London, Canada"]);
    });
});
