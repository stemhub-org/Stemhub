/** The branch every project starts with. The API keeps this name; the screen calls it the Original Mix. */
export const MAIN_BRANCH = "main";

/** What the main branch is called on screen (glossary: Branch, UI "Variation"; main, UI "Original Mix"). */
export const MAIN_BRANCH_LABEL = "Original Mix";

/** A branch's name as shown on screen: the main branch is the Original Mix, the others keep their own name. */
export function branchDisplayName(name: string): string {
    return name === MAIN_BRANCH ? MAIN_BRANCH_LABEL : name;
}

/** How many variations a project has, not counting the Original Mix, e.g. "2 variations". */
export function variationCountLabel(names: readonly string[]): string {
    const count = names.filter((name) => name !== MAIN_BRANCH).length;
    if (count === 0) return "No variations yet";
    return `${count} ${count === 1 ? "variation" : "variations"}`;
}
