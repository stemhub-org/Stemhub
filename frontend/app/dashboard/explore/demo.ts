// Example content shown while the API has nothing for these blocks, so the page can be reviewed as it
// will look. Each block marks it "Exemple" and none of it links or posts anywhere. Delete this file
// (and its uses) once explore gets its backend: likes, follows and challenges, and give those blocks
// back an empty message through Panel's `empty`.
import type { Challenge, CommunityEvent, ExploreProject } from "@/types/explore";

const HOUR = 3600 * 1000;
const at = (now: number, hours: number) => new Date(now + hours * HOUR).toISOString();

const PRODUCER_NAMES = ["mika.wav", "rhodes.lab", "ostinato", "floor.lights", "sevenths", "nightbus"];

export function demoProjects(now: number): ExploreProject[] {
    const projects = [
        ["Pass the aux", "Hip-Hop", 214],
        ["Half-time sketches", "Electronic", 168],
        ["Tape room", "Jazz", 97],
        ["Basement 909", "Electronic", 81],
        ["Night bus", "Pop", 64],
        ["Late drive", "House", 40],
    ] as const;
    return projects.map(([name, category, likes], index) => ({
        id: `example-project-${index}`,
        name,
        description: null,
        category,
        tags: null,
        like_count: likes,
        created_at: at(now, -index * 10),
        owner: { id: `example-producer-${index}`, username: PRODUCER_NAMES[index] },
    }));
}

export function demoChallenges(now: number): Challenge[] {
    return [
        {
            id: "example-challenge",
            title: "Retourne cette boucle",
            description: "Remixe une boucle de 4 mesures en 72\u00a0h.",
            level: "Ouvert à tous",
            prize: "Un retour de l’équipe sur ton mix",
            ends_at: at(now, 48),
            created_at: at(now, -24),
        },
    ];
}

/** The next January 3rd, 6 pm: far enough ahead to read as a real upcoming event. */
function nextJanuaryThird(now: number): string {
    const today = new Date(now);
    const year = today.getMonth() === 0 && today.getDate() < 3 ? today.getFullYear() : today.getFullYear() + 1;
    return new Date(year, 0, 3, 18).toISOString();
}

export function demoEvents(now: number): CommunityEvent[] {
    return [
        {
            id: "example-event",
            type: "Atelier",
            title: "Mixer les basses au casque",
            host_name: "rhodes.lab",
            event_date: nextJanuaryThird(now),
            created_at: at(now, -10),
        },
    ];
}
