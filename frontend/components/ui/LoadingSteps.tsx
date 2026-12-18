import { cn } from "@/lib/utils";

const STEPS = 16;
// one pass of the head over the 16 steps, in seconds
const PASS = 1.6;

/**
 * Loading, drawn as a sequencer: a playhead runs over 16 steps, with a word saying what loads.
 * The head is Ink by day and Lime at night; it stays still when motion is reduced.
 */
export function LoadingSteps({ label, className }: { label: string; className?: string }) {
    return (
        <div role="status" className={cn("flex w-full max-w-64 flex-col gap-2.5", className)}>
            <div aria-hidden="true" className="grid grid-cols-16 gap-[3px]">
                {Array.from({ length: STEPS }, (_, step) => (
                    <span
                        key={step}
                        className="h-2.5 bg-foreground/10 motion-safe:animate-[playhead_1.6s_steps(1)_infinite]"
                        style={{ animationDelay: `${(step * PASS) / STEPS}s` }}
                    />
                ))}
            </div>
            <span className="caps-label text-foreground-muted">{label}</span>
        </div>
    );
}
