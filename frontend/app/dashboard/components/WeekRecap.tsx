import { RollingNumber } from "@/components/ui/RollingNumber";
import type { WeekRecap as Recap } from "@/lib/session";

const dayOf = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** This week in one band: what was saved, touched, accepted and started. */
export function WeekRecap({ recap, weekStart }: { recap: Recap | undefined; weekStart: Date }) {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const cells = [
        { value: recap?.versions, text: recap?.versions === 1 ? "version saved" : "versions saved" },
        { value: recap?.projects, text: recap?.projects === 1 ? "project worked on" : "projects worked on" },
        { value: recap?.accepted, text: recap?.accepted === 1 ? "proposal accepted" : "proposals accepted" },
        { value: recap?.branches, text: recap?.branches === 1 ? "new variation" : "new variations" },
    ];

    return (
        <section aria-labelledby="week-recap" className="grid border border-line sm:grid-cols-2 xl:flex">
            <h2 id="week-recap" className="flex items-center border-b border-line px-5 py-3 caps-label text-foreground-muted sm:col-span-2 xl:border-r xl:border-b-0">
                This week
            </h2>
            {cells.map((cell) => (
                <p key={cell.text} className="flex min-w-0 flex-1 items-baseline gap-2.5 border-b border-line px-5 py-4 sm:even:border-r xl:border-r xl:border-b-0">
                    {cell.value === undefined ? (
                        <span aria-label="Loading" className="h-7 w-8 self-center bg-foreground/10" />
                    ) : (
                        <span className="font-display text-[1.75rem] leading-none font-extrabold lining-nums">
                            <RollingNumber value={cell.value} />
                        </span>
                    )}
                    <span className="text-sm text-foreground-muted">{cell.text}</span>
                </p>
            ))}
            <p className="flex items-center px-5 py-3 caps-label whitespace-nowrap text-foreground-muted sm:col-span-2">
                {dayOf(weekStart)} – {dayOf(weekEnd)}
            </p>
        </section>
    );
}
