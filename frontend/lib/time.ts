/** "09/03/2026" */
export function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "15 novembre 2026", for a calendar date without a time ("2026-11-15"): read as is, in no time zone. */
export function formatLongDate(date: string): string {
    return new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "à l’instant", "il y a 45 min", "il y a 5 h", "il y a 3 j", then the date after a week. */
export function formatTimeAgo(dateString: string, now: Date = new Date()): string {
    const date = new Date(dateString);
    const diffMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMinutes < 1) return "à l’instant";
    if (diffMinutes < 60) return `il y a ${diffMinutes}\u00a0min`;
    if (diffHours < 24) return `il y a ${diffHours}\u00a0h`;
    if (diffDays < 7) return `il y a ${diffDays}\u00a0j`;
    return formatDate(dateString);
}

/** "09/03/2026 à 14:05", for a tooltip next to a relative time. */
export function formatDateTime(dateString: string): string {
    const time = new Date(dateString).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return `${formatDate(dateString)} à ${time}`;
}
