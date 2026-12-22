// The part of the API's answers the app core uses (backend/src/stemhub/schemas.py).
// Fields it doesn't use are left out, so the API can add some freely.
import { z } from "zod";

const id = z.guid();

export const userSchema = z.object({ id, username: z.string(), email: z.string() });

export const projectSchema = z.object({ id, name: z.string(), owner_id: id });

export const branchSchema = z.object({
    id,
    project_id: id,
    name: z.string(),
    start_version_id: id.nullable(),
    created_by: id.nullable(),
    created_at: z.string(),
});

export const versionSchema = z.object({
    id,
    branch_id: id,
    created_by: id.nullable(),
    message: z.string().nullable(),
    parent_version_id: id.nullable(),
    merged_version_id: id.nullable(),
    source_daw: z.string().nullable(),
    source_project_filename: z.string().nullable(),
    // Checked by its own reader, when the files are needed.
    manifest_json: z.unknown(),
    created_at: z.string(),
});

export const missingFilesSchema = z.object({ missing: z.array(z.string().regex(/^[0-9a-f]{64}$/)) });

export type User = z.infer<typeof userSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Branch = z.infer<typeof branchSchema>;
export type Version = z.infer<typeof versionSchema>;

export interface NewVersion {
    /** Chosen by the app: sending the same save again never makes a second version. */
    version_id: string;
    /** The branch's latest version as the app knows it. The save is refused if there is a newer one. */
    expected_head_version_id: string | null;
    parent_version_id: string | null;
    message: string | null;
    /** Manifest v3 (backend/contracts). */
    manifest: unknown;
}
