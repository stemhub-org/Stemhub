// Example content shown while the API has nothing for these blocks, so the page can be reviewed as it
// will look. Each block marks it "Example" and none of it links or posts anywhere. Delete this file
// (and its uses) once explore gets its backend: likes, follows and challenges, and give those blocks
// back an empty message through Panel's `empty`.
import type { Challenge, CommunityEvent, ExploreProject, Producer } from "@/types/explore";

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

export const DEMO_PRODUCERS: Producer[] = [
    [1200, ["Hip-Hop"]],
    [840, ["Electronic", "House"]],
    [610, ["Jazz"]],
    [300, ["House", "Garage"]],
    [120, ["Jazz", "Trip-hop"]],
    [40, ["Pop"]],
].map(([followers, genres], index) => ({
    id: `example-producer-${index}`,
    username: PRODUCER_NAMES[index],
    avatar_url: null,
    bio: null,
    follower_count: followers as number,
    genres: genres as string[],
}));

export function demoChallenges(now: number): Challenge[] {
    return [
        {
            id: "example-challenge",
            title: "Flip this loop",
            description: "Remix a 4-bar loop in 72 hours.",
            level: "Open",
            prize: "A mix review by the team",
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
            type: "Workshop",
            title: "Mixing low end on headphones",
            host_name: "rhodes.lab",
            event_date: nextJanuaryThird(now),
            created_at: at(now, -10),
        },
    ];
}
