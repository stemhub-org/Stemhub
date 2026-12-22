// The branch made for a save that can't go on the one it was meant for:
// someone saved there since, or it is gone. The save is never lost nor blocked.
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import type { Branch } from "../api/schemas";
import type { Save } from "./store";

const MAX_BASE_LENGTH = 200;

/** What a name given here ends with. */
const DATE = / \d{4}-\d\d-\d\d \d\d\.\d\d( \(\d+\))?$/;

const two = (value: number) => String(value).padStart(2, "0");

/** "main 2026-12-22 14.05": where it comes from, and when it was saved. */
export function newBranchName(save: Save, branches: readonly Branch[], alsoTaken: readonly string[]): string {
    const base = branches.find(({ id }) => id === save.branch_id)?.name.replace(DATE, "").slice(0, MAX_BASE_LENGTH) ?? "Save";
    const time = new Date(save.created_at);
    const date = `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())} ${two(time.getHours())}.${two(time.getMinutes())}`;
    const taken = new Set([...branches.map(({ name }) => name), ...alsoTaken]);
    const wanted = `${base} ${date}`;
    let name = wanted;
    for (let copy = 2; taken.has(name); copy += 1) name = `${wanted} (${copy})`;
    return name;
}

/** The branch already made for this save, just before a crash or a network cut.
 * Another with the same name may be someone else's. */
export const findOwnBranch = ({ account, own_branch, version }: Save, branches: readonly Branch[]): Branch | undefined =>
    branches.find(
        ({ name, created_by, start_version_id: start }) =>
            name === own_branch?.name && created_by === account && (start === null || start === version.parent_version_id),
    );

/** Creates the branch from the version the save comes from; if that one is gone, an empty branch. */
export async function createOwnBranch(api: Pick<ApiClient, "createBranch">, save: Save, name: string): Promise<Branch> {
    const start = save.version.parent_version_id;
    try {
        return await api.createBranch(save.project_id, name, start);
    } catch (error) {
        if (start === null || !(error instanceof ApiError) || error.kind !== "refused" || error.status !== 400) throw error;
        return api.createBranch(save.project_id, name, null);
    }
}
