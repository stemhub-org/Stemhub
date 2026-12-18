import { StatusLed } from "@/components/ui/StatusLed";

const STEPS = [
    { title: "Install the plugin", text: "StemHub sits in FL Studio, next to your mixer.", note: "Installer coming soon" },
    { title: "Save a version", text: "From the plugin, in FL Studio. It shows up here, safe." },
    { title: "Invite a producer", text: "From New project or the project settings." },
];

/** Shown until the first version is saved, then the session takes its place. */
export function FirstSteps() {
    return (
        <section aria-labelledby="first-steps" className="border border-line">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <h2 id="first-steps" className="caps-label text-foreground">
                    First steps
                </h2>
                <p className="caps-label text-foreground-muted">Hidden after your first version</p>
            </div>
            <ol className="grid md:grid-cols-3">
                {STEPS.map((step, index) => (
                    <li key={step.title} className="flex flex-col gap-2.5 border-b border-line p-5 last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0">
                        {/* Lime at night only: Lime text vanishes on Paper */}
                        <span aria-hidden="true" className="font-display text-[2rem] leading-none font-extrabold lining-nums dark:text-accent">
                            0{index + 1}
                        </span>
                        <span className="font-bold dark:text-accent">{step.title}</span>
                        <span className="text-sm text-foreground-muted">{step.text}</span>
                        {step.note && <StatusLed status="idle" label={step.note} />}
                    </li>
                ))}
            </ol>
        </section>
    );
}
