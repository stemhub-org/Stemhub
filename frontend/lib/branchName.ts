import { plural } from "@/lib/format";

/** The branch every project starts with. The API keeps this name; the screen calls it the "Mix original". */
export const MAIN_BRANCH = "main";

/** What the main branch is called on screen (glossary: Branch, UI "Variante"; main, UI "Mix original"). */
export const MAIN_BRANCH_LABEL = "Mix original";

/** A branch's name as shown on screen: the main branch is the Mix original, the others keep their own name. */
export function branchDisplayName(name: string): string {
    return name === MAIN_BRANCH ? MAIN_BRANCH_LABEL : name;
}

/** How many variations a project has, not counting the Mix original, e.g. "2 variantes". */
export function variationCountLabel(names: readonly string[]): string {
    const count = names.filter((name) => name !== MAIN_BRANCH).length;
    return count === 0 ? "Pas encore de variante" : plural(count, "variante");
}
