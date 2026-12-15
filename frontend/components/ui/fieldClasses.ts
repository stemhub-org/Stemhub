import { cn } from "@/lib/utils";

export function fieldClasses(invalid: boolean): string {
    return cn(
        "w-full border-[1.5px] bg-background px-3 text-sm text-foreground placeholder:text-foreground-muted",
        "transition-colors duration-150 focus:outline-none",
        // a 1 px Line edge vanished on Paper: a firmer frame, Ink once the field is in use
        invalid ? "border-signal focus:border-signal" : "border-foreground/30 hover:border-foreground/60 focus:border-foreground"
    );
}
