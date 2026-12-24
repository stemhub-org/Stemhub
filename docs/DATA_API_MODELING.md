# Part 2: Data & API Modeling

This document describes StemHub's data model and the API the web app and the StemHub plugin use. Terms follow the glossary in [SPECIFICATION.md §19](./SPECIFICATION.md#19--glossary). How files are stored and moved (blobs, manifests, save and restore) is detailed in [content-addressed-storage.md](./content-addressed-storage.md).

---

## 1. Database Schema (Entity-Relationship Diagram)

StemHub uses a relational model (PostgreSQL) to keep version history exact. The ORM models in `backend/src/stemhub/models.py` are the source of truth; schema changes go through Alembic migrations.

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    USER ||--o{ COLLABORATOR : "is assigned to"
    PROJECT ||--o{ COLLABORATOR : has
    PROJECT ||--o{ BRANCH : has
    PROJECT ||--o{ BLOB : stores
    PROJECT ||--o{ PULL_REQUEST : has
    BRANCH ||--o{ VERSION : contains
    VERSION |o--o{ VERSION : "saved from (parent)"
    VERSION }o..o{ BLOB : "manifest references by sha256"
    BRANCH ||--o{ PULL_REQUEST : "source / target"

    USER {
        uuid id PK
        string email UK
        string username UK
        string password_hash
        string avatar_url
        text bio
        string location
        string website
        jsonb genres
        boolean is_active
        boolean is_admin
        datetime created_at
        boolean is_deleted
        datetime deleted_at
    }

    PROJECT {
        uuid id PK
        uuid owner_id FK
        string name
        text description
        string category "e.g. Techno, Jazz"
        jsonb tags
        int like_count
        boolean is_public
        datetime created_at
        boolean is_deleted
        datetime deleted_at
    }

    COLLABORATOR {
        uuid project_id PK, FK
        uuid user_id PK, FK
        string role "Admin, Editor, Viewer"
        datetime created_at
    }

    BRANCH {
        uuid id PK
        uuid project_id FK
        string name "e.g. main, feature-fast-tempo"
        uuid start_version_id FK "the version it was created from, may be null"
        uuid created_by FK "who created it, may be null"
        datetime created_at
        boolean is_deleted
        uuid deleted_by FK "who deleted it, may be null"
        datetime deleted_at
    }

    VERSION {
        uuid id PK
        uuid branch_id FK
        uuid created_by FK "author"
        uuid parent_version_id FK "the version it was saved from"
        uuid merged_version_id FK "the version an accepted pull request brought in, may be null"
        string message "the version text, may be null"
        string source_daw "e.g. FL Studio, Ableton Live"
        string source_project_filename "e.g. Song.flp"
        jsonb manifest_json "project file + assets by sha256"
        int manifest_version "3 from the desktop app, 2 from the plugin, 1 for older versions"
        datetime created_at
        boolean is_deleted
        uuid deleted_by FK "who deleted it, may be null"
        datetime deleted_at
    }

    BLOB {
        uuid project_id PK, FK
        string sha256 PK "hex SHA-256 of the bytes"
        bigint size_bytes
        string mime_type "best effort"
        text storage_uri "store and key of the file"
        int ref_count "live manifests referencing it"
        datetime created_at
    }

    PULL_REQUEST {
        uuid id PK
        uuid project_id FK
        uuid source_branch_id FK
        uuid target_branch_id FK
        string title
        text description
        string status "OPEN, MERGED, CLOSED"
        uuid source_head_version_id FK "Head of source at open time"
        uuid target_head_version_id FK "Head of target at open time"
        uuid created_by FK
        datetime created_at
        uuid closed_by FK
        datetime closed_at
        boolean is_deleted
        datetime deleted_at
    }
```

Notes:
- **Soft deletes.** Users, projects, branches, versions and pull requests are never removed; `is_deleted` + `deleted_at` hide them.
- **A version's files** are not rows: `manifest_json` lists the project file and the assets by SHA-256, and each hash is a `BLOB` row of the same project. The dotted line in the diagram is that reference; it is not a foreign key. `ref_count` counts the live manifests that reference a blob (see [content-addressed-storage.md](./content-addressed-storage.md)).
- **`message`** was called `commit_message` before; stored placeholder texts ("Save from plugin") were cleared to `NULL`.
- **`status = 'MERGED'`** is the stored value for an accepted pull request (branch promotion, no content merge).
- **Actor columns and account erasure.** `branch.created_by`, `branch.deleted_by` and `version.deleted_by` are `ON DELETE SET NULL` foreign keys: if a user's row is ever deleted (account erasure), the branch or version stays and loses its actor, and the deletion is not blocked.
- The social and community tables (`user_follow`, `platform_update`, `challenge`, `challenge_participant`, `event`, `event_attendee`) back the explore and community pages and are left out of the diagram.

---

## 2. API Definition

The backend is a RESTful API built with **FastAPI**; all bodies are JSON unless a file is uploaded. Routes need a signed-in user, except `/health`, `/ready`, the sign-up and sign-in routes, and the public listings of `/explore` and `/community`. A project someone can't read answers `404`, as if it didn't exist.

Access levels used below: **read** (owner, any collaborator, or anyone for a public project), **write** (owner, or a collaborator with the Admin or Editor role), **owner** (owner only).

### A. Authentication
Sign-in uses OAuth2 / JWT with an **HttpOnly cookie**; the StemHub plugin sends the same token as a bearer header.

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/auth/register` | `POST` | Create an account. Sets the `access_token` cookie. |
| `/auth/login` | `POST` | Sign in; returns the token and sets the `access_token` HttpOnly cookie. |
| `/auth/swagger-login` | `POST` | OAuth2 password form, for the `/docs` "Authorize" button. |
| `/auth/login/google` | `GET` | Start the Google OAuth2 flow. |
| `/auth/callback/google` | `GET` | Google OAuth2 callback. |
| `/auth/app/code` | `POST` | A two-minute code to sign in the desktop app that made `challenge`, as the signed-in user. |
| `/auth/app/token` | `POST` | The desktop app exchanges that code, with its secret `verifier`, for a 30-day token. |
| `/auth/password/forgot` | `POST` | Email a link to choose a new password. The answer never says whether the email has an account. |
| `/auth/password/reset` | `POST` | Change the password with the link's token (once, within 30 minutes) and sign out everywhere. |
| `/auth/logout` | `POST` | Clear the cookie. |
| `/auth/me` | `GET` | The signed-in user's profile. |
| `/auth/me` | `PUT` | Update the profile (username, bio, avatar, …). |
| `/auth/me/password` | `PUT` | Change the password. |
| `/auth/me/email` | `PUT` | Change the email address. |

**Example Request (`POST /auth/login`):**
```json
{
  "email": "user@example.com",
  "password": "secure_password"
}
```

**Example Response (`GET /auth/me`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "user@example.com",
  "username": "ProducerX",
  "avatar_url": null,
  "created_at": "2026-03-03T10:00:00Z",
  "is_active": true
}
```

---

### B. Projects

| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/projects/` | `GET` | | Projects the user owns or collaborates on. |
| `/projects/` | `POST` | | Create a project. Its `main` branch is created with it. |
| `/projects/{id}/summary` | `GET` | read | The project, its branches and up to 10 recent versions (of `?branch_id=`, else of every branch), `latest_version_id` and `has_preview`. |
| `/projects/{id}` | `PUT` | owner | Update name, description, category, visibility. |
| `/projects/{id}` | `DELETE` | owner | Soft-delete the project. |
| `/projects/{id}/preview` | `POST` | write | Upload the project's **preview**: a mixdown (`.wav`, `.mp3`, `.ogg` or `.flac`, multipart field `preview`) for listening on the web. One per project; a new upload replaces it. |
| `/projects/{id}/preview` | `GET` | read | Download the preview, with its original extension. |
| `/projects/{id}/preview` | `DELETE` | write | Remove the preview. |

**Example Response (`GET /projects/{id}/summary`, shortened):**
```json
{
  "project": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Summer Anthem",
    "category": "House",
    "is_public": false,
    "created_at": "2026-02-23T10:00:00Z",
    "owner": { "id": "…", "username": "ProducerX" }
  },
  "branches": [{ "id": "…", "project_id": "…", "name": "main", "created_at": "…" }],
  "recent_versions": [
    {
      "id": "…",
      "message": "Added lead synth",
      "created_at": "2026-02-24T18:12:00Z",
      "branch_name": "main",
      "author": { "id": "…", "username": "ProducerX" },
      "source_daw": "FL Studio",
      "source_project_filename": "Summer Anthem.flp"
    }
  ],
  "latest_version_id": "…",
  "has_preview": true
}
```

---

### Desktop app version

The desktop app sends its version in the `X-StemHub-App-Version` header. Below `STEMHUB_MIN_APP_VERSION`, every request is refused with `426` and `{"detail": {"error": "app_update_required", "minimum_version": "1.2.0"}}`. Clients that don't send the header (the website, the StemHub plugin) are never refused.

---

### C. Branches

| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/projects/{id}/branches/` | `POST` | write | Create a branch: `{"name": "…", "start_version_id": "…"}`. `start_version_id` is optional: any live version of the project (`400` otherwise), else the branch starts empty. |
| `/projects/{id}/branches/` | `GET` | read | List the project's branches (e.g. `main`, `feature-fast-tempo`). |
| `/branches/{id}` | `GET` | read | Get a branch. |
| `/branches/{id}` | `PUT` | owner | Rename a branch. |
| `/branches/{id}` | `DELETE` | owner | Soft-delete a branch. |

---

### D. Versions

| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/branches/{id}/versions/` | `GET` | read | The branch's live versions, newest first, all or [page by page](#history-pages). |
| `/branches/{id}/versions/from-manifest` | `POST` | write | **Save**: create a version from a manifest whose blobs are all uploaded. |
| `/branches/{id}/versions/compare` | `GET` | read | Mixer diff of two versions of the branch: `?base_version_id=…&target_version_id=…`. |
| `/branches/{id}/versions/diff-history` | `GET` | read | The branch's history, newest first, each version with its mixer diff against the version it was saved from (else the one before it). All or [page by page](#history-pages). |
| `/versions/{id}` | `GET` | read | A version, with its `manifest_json`. |
| `/versions/{id}/assets` | `GET` | read | The version's **assets** (UI: "Audio & MIDI files"), read from its manifest. |
| `/versions/{id}` | `PATCH` | author, owner or Admin | Edit the message: `{"message": "…"}` (blank or `null`: none). |
| `/versions/{id}` | `DELETE` | owner | Soft-delete a version; each blob its manifest references loses one reference. `409` if a branch starts from it and has no version of its own yet. |

<a id="history-pages"></a>
**History pages.** Both lists above take `limit` (1 to 100) and `before`, the id of the last version already received: `?limit=30`, then `?limit=30&before={last id}`, until a page has fewer than `limit` versions. A save or a deletion in between never shifts the pages. Without `limit`, the whole history is returned, as the website and the plugin ask. `404` if `before` isn't a version of the branch.

**Save flow** (details and failure handling in [content-addressed-storage.md](./content-addressed-storage.md)):
1. The StemHub plugin hashes the project file and its assets and sends the hashes to `POST /projects/{pid}/blobs/check-missing`.
2. It uploads each missing file with `PUT /projects/{pid}/blobs/{sha256}`.
3. It creates the version with `POST /branches/{bid}/versions/from-manifest`.

**Example Request (`POST /branches/{id}/versions/from-manifest`):**
```json
{
  "message": "Added lead synth",
  "parent_version_id": "9b2f…",
  "manifest": {
    "manifest_version": 2,
    "source_daw": "FL Studio",
    "source_project_filename": "Summer Anthem.flp",
    "project_file": { "sha256": "abc…", "size_bytes": 1843200, "path": "Summer Anthem.flp" },
    "assets": [
      { "sha256": "def…", "size_bytes": 4823040, "path": "Samples/kick.wav" }
    ]
  }
}
```

- `message` is optional (up to 500 characters). `commit_message` is still accepted in its place, so older StemHub plugins keep working.
- `parent_version_id` is the version the saved file was based on, when known; it must be a live version of this branch, or the one the branch started from (`400` otherwise).
- `expected_head_version_id` is the branch's latest version as the client knows it: its `start_version_id`, or `null`, while the branch has none of its own. If someone saved since, the save is refused with `409` and `{"detail": {"error": "outdated_save", "head_version_id": "…"}}`. Leave the field out for no such check (the StemHub plugin). Saves to one branch run one at a time, so of two sent at once only the first passes.
- `version_id` is an optional UUID the client picks for the new version. Sending the same save again, after a lost answer, returns the version already created. `409` with `version_id_taken` if it belongs to another branch or user, or was deleted.
- The manifest is v3 from the desktop app and v2 from the StemHub plugin (v1 is still accepted, see [content-addressed-storage.md](./content-addressed-storage.md)). In v1 and v2, `source_daw` must be `"FL Studio"` or `"Ableton Live"` (case and extra spaces are ignored; blank means unknown).
- Every referenced blob must already exist in the project, else `409` with `{"detail": {"error": "missing_blobs", "missing": ["def…"]}}`. On success each referenced blob gains one reference, in the same transaction as the version row.

**Example Response (`201`, `VersionResponse`):**
```json
{
  "id": "4c1d…",
  "branch_id": "def-456",
  "created_by": "550e8400-…",
  "message": "Added lead synth",
  "parent_version_id": "9b2f…",
  "merged_version_id": null,
  "source_daw": "FL Studio",
  "source_project_filename": "Summer Anthem.flp",
  "manifest_json": { "manifest_version": 2, "…": "…" },
  "manifest_version": 2,
  "created_at": "2026-02-24T18:12:00Z",
  "is_deleted": false,
  "deleted_at": null
}
```

**Example Response (`GET /versions/{id}/assets`):**
```json
[
  {
    "id": "def…:0",
    "path": "Samples/kick.wav",
    "name": "kick",
    "file_type": "wav",
    "size_bytes": 4823040
  }
]
```

`id` is `{sha256}:{index}` (two assets may hold the same bytes); `name` is the file name without its extension, taken from `path` (v1 manifests keep their stored `name`), and `file_type` comes from `path`. A version without a manifest returns `[]`. The project file itself is not listed.

**Mixer diff (`compare` and `diff-history`).** Only versions of one DAW that StemHub can read are compared (FL Studio for now, see [project-model.md](project-model.md#daw-adapters)). Mixers come from the project model of each version, read once per project file and shared with the pull request diffs. `compare` answers `400` when both ids are the same and `422` when they can't be compared or a project file can't be read; `diff-history` marks such entries `"unsupported"` with a `status_message` instead, and the first version of the branch `"initial"`.

```json
{
  "summary": { "total_changes": 2, "inserts_changed": 1, "slots_changed": 1, "parameter_changes": 1 },
  "changes": [
    {
      "type": "insert_volume_changed",
      "insert_index": 3,
      "insert_name": "Bass",
      "slot_index": null,
      "before": 1.0,
      "after": 0.8,
      "message": "…"
    },
    {
      "type": "slot_plugin_changed",
      "insert_index": 3,
      "insert_name": "Bass",
      "slot_index": 0,
      "before": "Fruity Limiter",
      "after": "Fruity Compressor",
      "message": "…"
    }
  ]
}
```

- `insert_index` uses FL Studio's numbering: the Master insert is `0`. It is `null` for a project-level change.
- `slot_index` is the effect slot's 0-based index; messages show it as FL Studio does (index + 1).
- Change types: `insert_added`, `insert_removed`, `insert_renamed`, `insert_enabled_changed`, `insert_volume_changed`, `insert_pan_changed`, `slot_added`, `slot_removed`, `slot_plugin_changed`, `slot_enabled_changed`, `slot_dry_wet_changed`, and `project_file_changed` (the project file changed but a mixer couldn't be read; `before`/`after` are `{sha256, size_bytes}`).
- **Contract change (#270):** volume, pan and dry/wet now use project-model units instead of raw FL integers: insert volume is a fader position `0…1.25` (`1.0` = 100%), pan is `−1…1`, and slot dry/wet is `0…1`. This applies to scalar changes and nested insert/slot payloads, including pull-request diffs. A raw volume change `12800 → 10240` is now `1.0 → 0.8`. No calibrated dB values are claimed. Sparse default inserts do not appear as deletions, and an unreadable mixer never appears as a mass removal.

**Project models:** `GET /versions/{id}/project-model` (read access) returns schema 0.1.0 musical content. `POST /api/admin/project-models/backfill` (admin only) warms existing live versions in bounded, resumable batches. See [project-model.md](project-model.md#extracted-models-and-cache-270) for cache lifetime, error responses and extraction limitations.

---

### E. Blobs (content-addressed storage)

| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/projects/{pid}/blobs/check-missing` | `POST` | write | `{"sha256s": [...]}` (at most 1000) → `{"missing": [...]}`: the hashes the project doesn't store yet. |
| `/projects/{pid}/blobs/{sha256}` | `PUT` | write | Upload one file (multipart field `file`). The server hashes the bytes and refuses a mismatch (`400`). Idempotent. |
| `/projects/{pid}/blobs/{sha256}` | `GET` | read | Download one file: the bytes (header `X-Blob-SHA256`), or a `307` to a short-lived signed URL (GCS, S3/R2). |
| `/api/admin/blobs/gc` | `POST` | admin | One pass of the sweep that deletes unreferenced blobs past the grace window. |

---

### F. Pull requests

| Endpoint | Method | Params | Description |
| :--- | :--- | :--- | :--- |
| `/projects/{id}/pull-requests` | `GET` | `id` | List pull requests of a project. |
| `/projects/{id}/pull-requests` | `POST` | `id` | Open a pull request (source → target branch, same project). `409` if an `OPEN` one already exists for the same pair. |
| `/pull-requests/{id}` | `GET` | `id` | Get a pull request. |
| `/pull-requests/{id}/diff` | `GET` | `id` | Mixer changes accepting would apply: the target branch's latest version compared with the source branch's latest version. `409` if the PR isn't open. |
| `/pull-requests/{id}/close` | `POST` | `id` | Close without accepting (`OPEN` → `CLOSED`; `409` if not open). `CLOSED` is terminal — users open a new PR instead of reopening. |
| `/pull-requests/{id}/accept` | `POST` | `id` | Accept (`OPEN` → `MERGED`) by promoting the source branch: a new version on the target reuses the source head's manifest (`parent_version_id`: the target head; `merged_version_id`: the source head; message `Accept PR: <title>`). Owner or Admin collaborator only (`403` for Editors, `404` for Viewers and non-members). `409` if the PR isn't open, a branch was deleted, the source has no version, or the target got a new version since the PR was opened. Optional body `{expected_source_head_version_id}`: the source version the reviewer saw (the diff's `head_version_id`); `409` if the source branch has a newer one. |

**Pull requests — state machine and invariants:**

```
OPEN ──/close───▶ CLOSED
  │
  └───/accept──▶ MERGED
```

- Accepting a pull request is branch promotion, with no content merge ([SPECIFICATION.md §8](./SPECIFICATION.md#8--open-technical-decisions)); the stored status is `MERGED`. The promoted version copies the source head's manifest, source DAW and file name; blobs are content-addressed, so storage holds no second copy of the files. The latest source version is promoted, even one saved after the PR was opened.
- Accepting and closing both lock the pull request row (`SELECT … FOR UPDATE`) before checking its status. Concurrent terminal transitions serialize: the second sees `MERGED` or `CLOSED` and gets `409` without promoting or overwriting the first transition.
- Both `CLOSED` and `MERGED` are terminal (SPECIFICATION.md §19). A closed PR is not reopened — users open a new PR. Any other transition answers `409`.
- At most one `OPEN` pull request per ordered `(source_branch_id, target_branch_id)` pair, enforced by the partial unique index `uq_pull_request_open_pair` (`WHERE status = 'OPEN' AND is_deleted = false`). Closed, accepted or soft-deleted PRs never block a new one; the reverse direction is a different pair.
- `source_head_version_id` / `target_head_version_id` record the head (latest live version) of each branch when the PR is opened (`NULL` if the branch had none). `Branch` has no head pointer, so this is the only record of what was proposed. Accepting compares `target_head_version_id` with the live head of the target and refuses (`409`) when the target moved: promoting over versions the reviewer never saw would bury them.
- `created_by` / `closed_by` record who opened and who closed the PR (nullable: a user may be soft-deleted, and `closed_by` is unset until closure).
- Every pull request response also carries `author` (`{id, username}`, `null` when unknown) and `source_branch` / `target_branch` (`{id, name, is_deleted}`, the branch as it is now, deleted or not), the same shapes as the activity feed. Clients can show names without extra calls; they are loaded in two queries whatever the number of PRs.
- `GET /pull-requests/{id}/diff` is computed on each call, never stored: the source branch can receive versions while the PR is open, and the diff must show what accepting would promote now. The page sends the diff's `head_version_id` back when accepting, so a version saved between loading the page and clicking Accept is refused instead of being promoted unseen. It reuses the mixer diff of the version history (FL Studio only). A comparison that cannot be made is a `status`, not an error: `compared` (with `summary` and `changes`), `unsupported` (not an FL Studio project, missing file, or a mixer the parser cannot read; `status_message` says which), `no_source_version`, `no_target_version`, `target_moved` (the target got versions since the PR was opened, so accepting would be refused).

---

### G. Collaborators, stats, activity, discovery

| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/projects/{id}/collaborators/` | `POST` | owner | Add a collaborator by `username`, with a `role` (Admin, Editor, Viewer). |
| `/projects/{id}/collaborators/` | `GET` | read | List collaborators. |
| `/projects/{id}/collaborators/{user_id}` | `DELETE` | owner | Remove a collaborator. |
| `/projects/{id}/stats/activity` | `GET` | read | Versions saved per day over 26 weeks: `daily_activity`, `total_versions`, `total_contributors`. |
| `/projects/{id}/stats/top-contributors` | `GET` | read | `contributors[]` with their number of `versions`. |
| `/projects/{id}/activity` | `GET` | read | The project's activity, newest first: versions saved and deleted, branches created and deleted, pull requests opened, accepted and closed. `?limit=30&cursor=…&types=…`. |
| `/explore/projects` | `GET` | | Public projects (`sort_by`, `tags`, `limit`, `offset`); each has `tempo_bpm` (number or `null`) and `key`. |
| `/explore/feed`, `/explore/producers`, `/explore/changelog` | `GET` | | Activity feed (signed in), producers, platform updates. |
| `/community/challenges`, `/community/events` | `GET` | | Challenges and events; signed-in users join with `POST /community/challenges/{id}/join` and `POST /community/events/{id}/register`. |
| `/users/{username}` | `GET` | signed in | A producer's public profile: `bio`, `location`, `website`, `genres`, `follower_count`, `following_count`, `public_project_count`, `new_followers_24h` and `is_following` (whether you follow them). Never the email. |
| `/users/{username}/projects` | `GET` | signed in | Their public projects, newest first, shaped like `/explore/projects` (`limit`, `offset`). |
| `/users/{username}/followers`, `/users/{username}/following` | `GET` | signed in | Who follows them, who they follow: `id`, `username`, `avatar_url`, `followed_at`, most recent follow first (`limit`, `offset`). |
| `/users/{username}/follow` | `PUT`, `DELETE` | signed in | Follow or unfollow; `204`. |
| `/api/admin/*` | | admin | Users, stats, admin/active toggles. |
| `/health`, `/ready` | `GET` | | Liveness and readiness probes. |

**Profiles and following (`/users`).**

- The username is matched without regard to case. A deleted or inactive account answers `404`, and is never listed or counted among anyone's followers or following.
- Each count is counted over the same rows as its list, so `follower_count` is always the length of the whole followers list. `new_followers_24h` counts the followers gained over the last 24 hours.
- Following twice, or unfollowing someone you don't follow, is not an error: both answer `204` and leave the same state, so a client can safely retry. Following yourself answers `400`.

**Project activity (`GET /projects/{id}/activity`).** The feed is read from the project's versions, branches and pull requests; there is no event table. Each item has a `type` and the time it `occurred_at`:

| `type` | `occurred_at` | `actor` | Details |
| :--- | :--- | :--- | :--- |
| `version_saved` | the version's `created_at` (deleted versions too: they were saved) | its author | `branch`, `version` |
| `version_deleted` | the version's `deleted_at` | who deleted it | `branch`, `version` |
| `branch_created` | the branch's `created_at` | who created it | `branch` |
| `branch_deleted` | the branch's `deleted_at` | who deleted it | `branch` |
| `pull_request_opened` | the pull request's `created_at` | who opened it | `pull_request` |
| `pull_request_merged` | `closed_at` of a pull request accepted (`MERGED`) | who accepted it | `pull_request` |
| `pull_request_closed` | `closed_at` of a pull request closed without being accepted (`CLOSED`) | who closed it | `pull_request` |

- `id` is `{type}:{id of the version, branch or pull request}`: unique and stable, so a client can de-duplicate on it. `actor` is also `null` when the user isn't known, and for branches and version deletions from before their creator and deleter were recorded (#290).
- `branch.is_deleted` and `pull_request.status` are the branch's and pull request's current state, not their state when the event happened. Versions of a deleted branch stay in the feed.
- Soft-deleted pull requests are left out entirely. A deletion without `deleted_at` has no time, so it isn't listed.
- Items are ordered by `occurred_at`, then `id`, both descending. A page holds at most `limit` items (1–100, default `30`; out of range: `422`). `next_cursor` is an opaque string: pass it back unchanged as `cursor` to get the next page, which starts right after the last item (items sharing a timestamp are neither skipped nor repeated). It is `null` on the last page. A cursor the server didn't produce answers `400`.
- `types` keeps only the given types; repeat it for several (`?types=version_saved&types=pull_request_opened`). Keep the same `types` while paging. An unknown type answers `422`.

```json
{
  "items": [
    {
      "id": "pull_request_merged:6351a6c0-…",
      "type": "pull_request_merged",
      "occurred_at": "2026-11-01T09:45:00Z",
      "actor": { "id": "11b27244-…", "username": "maya" },
      "branch": null,
      "version": null,
      "pull_request": {
        "id": "6351a6c0-…",
        "title": "Faster tempo",
        "status": "MERGED",
        "source_branch": { "id": "eadd778b-…", "name": "feature-fast-tempo", "is_deleted": false },
        "target_branch": { "id": "765a6665-…", "name": "main", "is_deleted": false }
      }
    },
    {
      "id": "version_saved:f01fffbf-…",
      "type": "version_saved",
      "occurred_at": "2026-11-01T09:20:00Z",
      "actor": { "id": "c06598a8-…", "username": "demo" },
      "branch": { "id": "eadd778b-…", "name": "feature-fast-tempo", "is_deleted": false },
      "version": {
        "id": "f01fffbf-…",
        "message": "Faster hi-hats",
        "source_daw": "FL Studio",
        "source_project_filename": "beat.flp"
      },
      "pull_request": null
    }
  ],
  "next_cursor": "MjAyNi0xMS0wMVQwOToyMDowMCswMDowMHx2ZXJzaW9uX3NhdmVkOmYwMWZmZmJm…"
}
```

---

## 3. OpenAPI Standard (Swagger)

A standard OpenAPI specification is available at `/docs` when the backend is running. It keeps the contract between the Python backend, the web app and the StemHub plugin consistent; when this document and `/docs` disagree, `/docs` (generated from the code) wins.
