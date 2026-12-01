import { useId } from "react";
import { cn } from "@/lib/utils";

export interface ChoiceChipsProps<T extends string> {
    legend: string;
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    /** chips: separate tags that wrap. joined: one block, like a two-position switch. */
    variant?: "chips" | "joined";
    /** keep the legend for screen readers only */
    hideLegend?: boolean;
    className?: string;
}

/** Pick one option. Real radio buttons underneath, so arrows and Tab work as usual. */
export function ChoiceChips<T extends string>({
    legend,
    options,
    value,
    onChange,
    variant = "chips",
    hideLegend = false,
    className,
}: ChoiceChipsProps<T>) {
    const name = useId();
    const joined = variant === "joined";

    return (
        <fieldset className={cn("min-w-0", className)}>
            <legend className={hideLegend ? "sr-only" : "mb-2 caps-label text-foreground-muted"}>{legend}</legend>
            <div className={cn("flex", joined ? "w-fit border border-line p-0.5" : "flex-wrap gap-2")}>
                {options.map((option) => (
                    <label key={option.value} className="cursor-pointer">
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                            className="peer sr-only"
                        />
                        <span
                            className={cn(
                                "flex h-9 items-center px-3 caps-label transition-colors duration-150",
                                "peer-checked:bg-primary peer-checked:text-primary-foreground",
                                "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-foreground",
                                // hover only on the options that aren't picked, or the text turns white on Lime
                                "peer-not-checked:hover:text-foreground",
                                joined
                                    ? "text-foreground-muted"
                                    : "border border-line text-foreground-muted peer-not-checked:hover:border-border-hover peer-checked:border-primary"
                            )}
                        >
                            {option.label}
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
