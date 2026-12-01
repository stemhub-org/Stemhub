# Explore — Creator Ranking

How the explore page decides which creators to show at the top of its **Top Creators** card (issue #332). The card switches between two rankings: **Trending** and **Most viewed**.

## Who is ranked

A creator is ranked when their account is active, not deleted, and owns at least one **public**, non-deleted project. Accounts with only private projects never appear: there is nothing of theirs to show to other people.

## What is counted

| Signal | Where it comes from | Counted once per |
|---|---|---|
| View | Someone opens a public project page (`GET /projects/{id}/summary`) | viewer, project and day (UTC) |
| New follower | A `user_follow` row created for the creator | follower |
| Version | A version pushed on one of the creator's public projects, by anyone | version |

A view is **not** counted when:

- the viewer is the owner or a collaborator of the project, so nobody can push themselves up by opening their own work;
- the project is private or deleted;
- the same person already opened that project today. Reloading or switching branches adds nothing.

Views are stored in the `project_view` table (`backend/src/stemhub/project_views.py`). They are deleted with their project or with the viewer's account, and listed in the viewer's data export.

## Most viewed

Views of the creator's public projects over the **last 30 days**.

Ties: more followers first, then the higher trending score, then username (A→Z).

## Trending

What happened around the creator over the **last 7 days**, recent events weighing more than older ones:

```
score = views + 5 × new followers + min(2 × versions, 10)
```

where each event is first multiplied by the weight of its age:

| Age of the event | < 24 h | 1 to 3 days | 3 to 7 days |
|---|---|---|---|
| Weight | 1 | 0.5 | 0.25 |

So a view today is worth 1, the same view two days ago 0.5, five days ago 0.25. After 7 days it no longer counts toward trending (but still counts toward most viewed for 30 days).

Example — over the last week a creator got:

- 4 views today, 2 views two days ago, 4 views five days ago → 4 + 1 + 1 = **6**
- 2 new followers yesterday morning (more than 24 h ago) → 5 × 2 × 0.5 = **5**
- 2 versions pushed five days ago → 2 × 2 × 0.25 = **1**

Trending score: **12**.

Why these choices:

- **A follower is worth 5 views**: following is a deliberate choice, opening a page isn't.
- **Versions are capped at 10 points**: activity matters, but pushing 50 versions in a day must not make anyone trend without anyone looking at their work.
- **Age buckets instead of a continuous decay**: easier to explain, and the numbers on the card can be checked by hand.

Ties: more followers first, then more views over 30 days, then username (A→Z).

Creators with nothing in the window score 0 and come after everyone with activity, by followers. The list is therefore never empty as long as someone has a public project.

## API

```
GET /explore/producers?sort=trending|most_viewed&limit=20&offset=0
```

`sort` defaults to `trending`; any other value is a 422. Each creator comes with what its rank is based on:

| Field | Meaning |
|---|---|
| `follower_count` | All-time followers |
| `public_project_count` | Public, non-deleted projects |
| `views_30d` | Views of their public projects, last 30 days |
| `views_7d` | Same, last 7 days |
| `new_followers_7d` | Followers gained in the last 7 days |
| `versions_7d` | Versions pushed on their public projects in the last 7 days |
| `trending_score` | The score above, rounded to 2 decimals |

## Code

| File | Role |
|---|---|
| `backend/src/stemhub/creator_ranking.py` | Weights, windows and scoring: the only place to change the rules |
| `backend/src/stemhub/creator_signals.py` | One SQL query aggregating the counts per creator |
| `backend/src/stemhub/project_views.py` | Recording views |
| `frontend/app/dashboard/explore/creatorRanking.ts` | The two rankings and the sentence explaining each rank on the card |
| `frontend/app/dashboard/explore/components/DiscoverTab.tsx` | The "Top producers" block and its Trending / Most viewed switch |

The counts are aggregated by Postgres. Scoring and sorting run in Python on one row per ranked creator, which is fine at the current scale; past several thousand public creators, the score should move into the query so it can be ordered and paginated there.

## Known limits

- The app has no follow or like button yet, so for now views and versions drive both rankings.
- Views are only recorded when a project page is opened, not when a project appears in a list.
