/** "Mar 9, 2026": always in words, as 3/9/2026 reads March 9 or 3 September depending on the reader. */
export function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** "just now", "45m ago", "5h ago", "3d ago", then the date after a week. */
export function formatTimeAgo(dateString: string, now: Date = new Date()): string {
    const date = new Date(dateString);
    const diffMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMinutes < 1) return "just now";
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return formatDate(dateString);
}

/** "Mar 9, 2026 · 14:05", for a tooltip next to a relative time. */
export function formatDateTime(dateString: string): string {
    const time = new Date(dateString).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return `${formatDate(dateString)} · ${time}`;
}

/** The part of the day a studio session falls in, for the dashboard title. */
export function sessionOf(hour: number): "Morning" | "Afternoon" | "Evening" | "Night" {
    if (hour >= 5 && hour < 12) return "Morning";
    if (hour >= 12 && hour < 17) return "Afternoon";
    if (hour >= 17 && hour < 22) return "Evening";
    return "Night";
}
