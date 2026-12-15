# Beta pre-registration

The `/beta` page lets producers ask to test StemHub before it opens. The team picks its beta testers among them (ROADMAP: 20 qualified external testers by the end of March 2027, beta test from March to May 2027).

## What the page asks

| Field | Values | Why |
|-------|--------|-----|
| Email | required | How we reach them when a seat opens. |
| DAW | FL Studio, Ableton, Logic, Reaper, Bitwig, Other | The desktop app follows FL Studio first: testers on it come first. |
| Level | Beginner, Hobbyist, Semi-pro, Pro | To match the personas (PERSONAS_USE_CASES.md). |
| Note | optional, 1000 characters | How they handle project versions today. |
| Consent | required | To be contacted about the beta, under the Privacy Policy. |

The page is linked from the landing navbar ("Bêta") and listed in the sitemap.

## API

`POST /beta-signups` (backend `routers/beta.py`) stores one row in `beta_signup` per email, in lowercase. It:

- answers `201 {"status": "registered"}` whether the email was new or already on the list, and keeps the first answers, so the page never reveals who signed up;
- counts every attempt against a limit of 5 per IP and hour (`rate_limit_hit`, action `beta_signup`), then answers 429 with `Retry-After`;
- refuses with 422 a missing consent, an unknown DAW or level, or a note over 1000 characters.

Consent is not stored: a row only exists once it was given, and its `created_at` is when.

## Reading the list

No admin screen yet. From the database:

```sql
SELECT email, daw, level, message, created_at FROM beta_signup ORDER BY created_at;
```
