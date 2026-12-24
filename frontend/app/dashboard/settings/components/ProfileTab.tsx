"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { useUpdateProfile } from "@/lib/account";
import { errorMessage } from "@/lib/api";
import { genreLabel } from "@/lib/genres";
import { searchPlaces, withCountry, type PlaceSuggestion } from "@/lib/places";
import type { UserProfile } from "@/types/user";
import { Block } from "./Block";
import { StylesPicker } from "./StylesPicker";

const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

/** The only place to edit the profile; the profile page links here. */
export function ProfileTab({ user }: { user: UserProfile }) {
    const toast = useToast();
    const updateProfile = useUpdateProfile();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const initial = {
        username: user.username,
        avatar_url: user.avatar_url ?? "",
        bio: user.bio ?? "",
        location: user.location ?? "",
        website: user.website ?? "",
        genres: user.genres ?? [],
    };
    const [form, setForm] = useState(initial);
    const changed = (Object.keys(initial) as (keyof typeof initial)[]).some((key) =>
        key === "genres" ? form.genres.join(",") !== initial.genres.join(",") : form[key] !== initial[key],
    );
    const [picking, setPicking] = useState(false);
    const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
    const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const onPicture = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (file.size > MAX_PICTURE_BYTES) {
            toast.error("Cette photo dépasse 2\u00a0Mo. Choisis-en une plus légère.");
            return;
        }
        const reader = new FileReader();
        reader.onloadend = () => setForm((current) => ({ ...current, avatar_url: reader.result as string }));
        reader.readAsDataURL(file);
    };

    const onLocation = (value: string) => {
        setForm((current) => ({ ...current, location: value }));
        if (searchTimer.current) clearTimeout(searchTimer.current);
        // Nominatim allows one request per second: wait for a pause in typing.
        searchTimer.current = setTimeout(async () => setPlaces(await searchPlaces(value)), 600);
    };

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        // a bare city gets its country: "Paris" is saved as "Paris, France"
        const location = await withCountry(form.location);
        setForm((current) => ({ ...current, location }));
        updateProfile.mutate(
            {
                username: form.username.trim(),
                // an emptied field is sent as "", not null: the backend skips nulls and would keep the old value
                avatar_url: form.avatar_url,
                bio: form.bio.trim(),
                location,
                website: form.website.trim(),
                genres: form.genres,
            },
            {
                onSuccess: () => toast.success("Modifications enregistrées."),
                onError: (error) => toast.error(errorMessage(error, "Impossible d’enregistrer ton profil.")),
            },
        );
    };

    return (
        <form onSubmit={onSubmit} className="flex flex-col">
            <section className="artist-strip" aria-label="Photo">
                <div className="artist-info">
                    <Avatar src={form.avatar_url || null} alt={form.username} name={form.username} className="size-20 shrink-0 object-cover" />
                    <div className="min-w-0 flex-1">
                        <h2 className="truncate">{form.username || user.username}</h2>
                        <p>JPG, PNG ou WebP · 2&nbsp;Mo max.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPicture} className="hidden" />
                        <Button
                            type="button"
                            icon={<Camera size={15} />}
                            variant="secondary"
                            size="sm"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {form.avatar_url ? "Changer la photo" : "Ajouter une photo"}
                        </Button>
                        {form.avatar_url && (
                            <Button
                                type="button"
                                variant="remove"
                                size="sm"
                                onClick={() => setForm((current) => ({ ...current, avatar_url: "" }))}
                            >
                                Retirer
                            </Button>
                        )}
                    </div>
                </div>
            </section>

            <Block title="À propos de toi" aside="Ce que les autres producteurs voient sur ton profil.">
                <Field label="Nom d’utilisateur" htmlFor="settings-username">
                    <Input
                        id="settings-username"
                        required
                        value={form.username}
                        onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
                    />
                </Field>
                <Field label="Bio" htmlFor="settings-bio">
                    <Textarea
                        id="settings-bio"
                        rows={3}
                        value={form.bio}
                        onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))}
                        placeholder="Ce que tu fais, ce que tu cherches, avec qui tu aimerais bosser."
                    />
                </Field>
                <div className="grid gap-5 md:grid-cols-2">
                    <div className="relative">
                        <Field label="Lieu" htmlFor="settings-location">
                            <Input
                                id="settings-location"
                                autoComplete="off"
                                value={form.location}
                                onChange={(event) => onLocation(event.target.value)}
                                placeholder="Paris, France"
                            />
                        </Field>
                        {places.length > 0 && (
                            <ul
                                aria-label="Lieux"
                                className="absolute inset-x-0 top-full z-30 mt-1 border-[1.5px] border-foreground bg-background"
                            >
                                {places.map((place) => (
                                    <li key={place.place_id}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setForm((current) => ({ ...current, location: place.short_name }));
                                                setPlaces([]);
                                            }}
                                            className="block min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] focus-visible:outline-none"
                                        >
                                            {place.short_name}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <Field label="Site web" htmlFor="settings-website">
                        <Input
                            id="settings-website"
                            type="url"
                            value={form.website}
                            onChange={(event) => setForm((current) => ({ ...current, website: event.target.value }))}
                            placeholder="https://tonsite.fr"
                        />
                    </Field>
                </div>
            </Block>

            <Block title="Styles de production" aside="Le genre de musique que tu fais, pour que les producteurs aux mêmes goûts te trouvent.">
                <div className="flex flex-wrap items-center gap-2">
                    {form.genres.length === 0 && <p className="text-sm text-foreground-muted">Aucun style choisi.</p>}
                    {form.genres.map((genre) => (
                        <span key={genre} className="flex h-8 items-center rounded-full border border-line px-3 caps-label first-letter:uppercase">
                            {genreLabel(genre)}
                        </span>
                    ))}
                    <Button type="button" variant="ghost" size="sm" onClick={() => setPicking(true)}>
                        {form.genres.length ? "Changer les styles" : "Choisir tes styles"}
                    </Button>
                </div>
                <StylesPicker
                    open={picking}
                    selected={form.genres}
                    onClose={() => setPicking(false)}
                    onChange={(genres) => setForm((current) => ({ ...current, genres }))}
                />
            </Block>

            <div className="save-row" data-dirty={changed}>
                {changed && (
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={updateProfile.isPending}
                        onClick={() => {
                            setForm(initial);
                            setPlaces([]);
                        }}
                    >
                        Annuler
                    </Button>
                )}
                <Button type="submit" loading={updateProfile.isPending}>
                    Enregistrer
                </Button>
            </div>
        </form>
    );
}
