/** A project's categories: `value` is what the API stores, `label` what the screen shows. */
export const PROJECT_CATEGORIES = [
    { value: "General", label: "Général" },
    { value: "Electronic", label: "Électronique" },
    { value: "Hip-Hop", label: "Hip-Hop" },
    { value: "Pop", label: "Pop" },
    { value: "Rock", label: "Rock" },
    { value: "Jazz", label: "Jazz" },
    { value: "Classical", label: "Classique" },
    { value: "Other", label: "Autre" },
];

/** A category in French; one saved outside the list (by the plugin, for example) is shown as it is. */
export function categoryLabel(value: string | null | undefined): string {
    if (!value) return "Général";
    return PROJECT_CATEGORIES.find((category) => category.value === value)?.label ?? value;
}
