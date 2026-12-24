// The Overview used to keep the date of the last visit in the browser.
// Nothing writes it any more, but browsers that visited before still hold it.

const KEY = "stemhub.last-session";

export function forgetLastSession(): void {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // nothing to forget
    }
}
