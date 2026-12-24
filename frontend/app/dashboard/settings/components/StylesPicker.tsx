"use client";

import { useState } from "react";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { GENRE_GROUPS, genreLabel } from "@/lib/genres";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

interface StylesPickerProps {
    open: boolean;
    selected: string[];
    onClose: () => void;
    onChange: (genres: string[]) => void;
}

/** Picks production styles; the choice is saved with the rest of the profile. */
export function StylesPicker({ open, selected, onClose, onChange }: StylesPickerProps) {
    const [search, setSearch] = useState("");
    const needle = search.trim().toLowerCase();
    const groups = GENRE_GROUPS.map((group) => ({
        ...group,
        genres: group.genres.filter((genre) => genreLabel(genre).includes(needle)),
    })).filter((group) => group.genres.length > 0);

    const toggle = (genre: string) =>
        onChange(selected.includes(genre) ? selected.filter((picked) => picked !== genre) : [...selected, genre]);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title="Styles de production"
            className="max-w-3xl"
            footer={<Button onClick={onClose}>Terminé · {plural(selected.length, "style")}</Button>}
        >
            <div className="flex flex-col gap-6">
                <label className="relative block">
                    <span className="sr-only">Trouver un style</span>
                    <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted" />
                    <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Trouver un style" className="pl-9" />
                </label>
                <div className="flex max-h-[50vh] flex-col gap-6 overflow-y-auto pr-1">
                    {groups.length === 0 && <p className="text-sm text-foreground-muted">Aucun style ne correspond à «&nbsp;{search.trim()}&nbsp;».</p>}
                    {groups.map((group) => (
                        <fieldset key={group.label} className="flex flex-col gap-3">
                            <legend className="mb-3 caps-label text-foreground-muted">{group.label}</legend>
                            <div className="flex flex-wrap gap-2">
                                {group.genres.map((genre) => {
                                    const picked = selected.includes(genre);
                                    return (
                                        <button
                                            key={genre}
                                            type="button"
                                            aria-pressed={picked}
                                            onClick={() => toggle(genre)}
                                            className={cn(
                                                "flex h-9 items-center gap-1.5 border px-3 caps-label transition-colors duration-150",
                                                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground",
                                                picked
                                                    ? "border-primary bg-primary text-primary-foreground"
                                                    : "border-line text-foreground-muted hover:border-border-hover hover:text-foreground",
                                            )}
                                        >
                                            {picked && <Check size={12} aria-hidden="true" />}
                                            {genreLabel(genre)}
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                    ))}
                </div>
            </div>
        </Dialog>
    );
}
