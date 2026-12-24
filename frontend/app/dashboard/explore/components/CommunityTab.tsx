import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { plural } from "@/lib/format";
import { apiFetch, errorMessage } from "@/lib/api";
import { useChallenges, useCommunityEvents } from "@/lib/queries";
import type { Challenge, CommunityEvent } from "@/types/explore";
import { demoChallenges, demoEvents } from "../demo";
import { Panel } from "./Panel";

const DAY = 24 * 3600 * 1000;

/** Running challenges and upcoming events, each with its one action. */
export function CommunityTab() {
    const challenges = useChallenges();
    const events = useCommunityEvents();
    // read the clock once, so the days left don't change between two renders
    const [now] = useState(() => Date.now());
    // examples until there is real data, see demo.ts
    const challengesAreExamples = challenges.data?.length === 0;
    const eventsAreExamples = events.data?.length === 0;
    const shownChallenges = challengesAreExamples ? demoChallenges(now) : (challenges.data ?? []);
    const shownEvents = eventsAreExamples ? demoEvents(now) : (events.data ?? []);

    return (
        <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel
                title="Défis en cours"
                aside="Participe pour gagner des prix"
                status={challenges}
                example={challengesAreExamples}
            >
                <ul>
                    {shownChallenges.map((challenge) => (
                        <ChallengeRow key={challenge.id} challenge={challenge} now={now} example={challengesAreExamples} />
                    ))}
                </ul>
            </Panel>
            <Panel
                title="Événements à venir"
                aside="Ateliers et streams"
                status={events}
                example={eventsAreExamples}
            >
                <ul>
                    {shownEvents.map((event) => (
                        <EventRow key={event.id} event={event} example={eventsAreExamples} />
                    ))}
                </ul>
            </Panel>
        </div>
    );
}

/** One click that posts, with a toast either way. An example only says it is one. */
function usePostAction(path: string, success: string, failure: string, example: boolean) {
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const run = async () => {
        if (example) {
            toast.success("Ceci est un exemple. Les vrais arriveront ici.");
            return;
        }
        setBusy(true);
        try {
            await apiFetch(path, { method: "POST" });
            toast.success(success);
        } catch (error) {
            toast.error(errorMessage(error, failure));
        } finally {
            setBusy(false);
        }
    };
    return { busy, run };
}

function ChallengeRow({ challenge, now, example }: { challenge: Challenge; now: number; example: boolean }) {
    const join = usePostAction(
        `/community/challenges/${challenge.id}/join`,
        `Tu participes à «\u00a0${challenge.title}\u00a0».`,
        "Impossible de participer à ce défi.",
        example,
    );
    const daysLeft = Math.max(0, Math.ceil((new Date(challenge.ends_at).getTime() - now) / DAY));

    return (
        <li className="flex flex-col gap-4 border-b border-line p-5 last:border-b-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="min-w-0 font-bold break-words">{challenge.title}</p>
                <Badge>{challenge.level}</Badge>
            </div>
            <p className="text-sm text-foreground-muted">{challenge.description}</p>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm">
                    <span className="text-foreground-muted">À gagner&nbsp;: </span>
                    <strong>{challenge.prize}</strong>
                    <span className="text-foreground-muted tabular-nums"> · encore {plural(daysLeft, "jour")}</span>
                </p>
                <Button size="sm" loading={join.busy} onClick={join.run}>
                    Participer
                </Button>
            </div>
        </li>
    );
}

function EventRow({ event, example }: { event: CommunityEvent; example: boolean }) {
    const register = usePostAction(
        `/community/events/${event.id}/register`,
        `C’est noté pour «\u00a0${event.title}\u00a0».`,
        "Impossible de t’inscrire à cet événement.",
        example,
    );
    const date = new Date(event.event_date);

    return (
        <li className="flex flex-wrap items-center gap-4 border-b border-line p-5 last:border-b-0">
            <div className="flex w-14 shrink-0 flex-col items-center border border-line py-2 leading-none">
                <span className="caps-label text-foreground-muted">{date.toLocaleDateString("fr-FR", { month: "short" })}</span>
                <span className="mt-1 text-xl font-extrabold tabular-nums">{date.getDate()}</span>
            </div>
            <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-1">
                <span className="caps-label text-foreground-muted">{event.type || "Événement"}</span>
                <p className="font-bold break-words">{event.title}</p>
                <p className="text-sm text-foreground-muted">
                    {event.host_name} · {date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                </p>
            </div>
            <Button variant="secondary" size="sm" className="ml-auto" loading={register.busy} onClick={register.run}>
                S’inscrire
            </Button>
        </li>
    );
}
