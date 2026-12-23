# Frontend kit

The web app has a small set of shared components in `frontend/components/ui`. Use them before writing your own, it keeps every page looking the same.

To see them all, run the app and open http://localhost:3000/kit (it only works locally, stemhub.fr answers 404). There's a light/dark switch at the top, check both.

## The few rules

- Lime is for the one thing to do on a screen: the main button, the active tab, something new. Not for decoration.
- Never Lime text on a white background, you can't read it. In light mode the accent is black (`accent` already handles that).
- Use the theme colours (`background`, `foreground`, `foreground-muted`, `line`, `accent`), never a hex value in a component.
- Square corners, 1px borders, no blurry shadows, no gradients.
- Titles are Syne, always uppercase, and only when there's room (20px and up). Everything small (labels, tags, avatars, timecodes) is Jakarta.
- Labels in caps: `caps-label`.
- Animations must stop when the system asks for less motion (`motion-reduce:`).
- Check every page in light and dark, at 1440, 1024 and 390px.

## What to use

| I need... | Use |
|-----------|-----|
| A button | `Button`. `primary` once per screen, otherwise `secondary` or `ghost`. `danger` / `remove` to delete |
| A small status or tag | `Badge` |
| A filter or a choice between a few options | `ChoiceChips` (`joined` for filters and tabs) |
| A text field | `Input` or `Textarea`, inside a `Field` for the label, hint and error |
| A dropdown | `Select`, not the native one |
| A checkbox | `Checkbox` |
| A panel | `Card` |
| Someone's picture | `Avatar` (falls back to initials) |
| The state of something (syncing, failed...) | `StatusLed`, always with its word |
| Key numbers | `StatGrid`: `flat` on busy pages, `display` for the big ones, `console` in admin |
| Activity over time | `StepGrid` |
| The "hardware" look (player, plugin card) | `DevicePanel` + `DeviceScreen`, max one or two per page |
| A confirmation or a small form on top of the page | `Dialog` |
| "View all →" or "← Back" | `DirectionLink` |
| Waiting | `LoadingSteps` |
| Something failed | `ErrorState`, with `onRetry` when it makes sense |
| A paged list | `Pagination` |
| Showing what's selected | `Corners` |
| Tab labels / a number that changes | `RollingLabel` / `RollingNumber` |

For icons, use `components/StudioIcons.tsx` (pads, clips, faders...) for the app's pages and actions. lucide is fine for small generic ones (close, arrows, trash).

The floating bar, the account menu and the day/night fader are in `components/` (`NavBar`, `AccountMenu`, `ThemeSwitch`). `AppShell` already puts them on every signed-in page, so you rarely need them yourself.

## Words

We talk to producers, not developers. No Git words on screen. The code and the API keep their names; only the screen changes.

| In code | On screen (app) | Landing page (FR) |
|---|---|---|
| branch | Variation | variante |
| `main` | Original Mix (`branchDisplayName` in `lib/branchName.ts`) | mix original |
| pull request | Proposal | proposition |
| merge, `MERGED` | Accept, Accepted | accepter |
| close, `CLOSED` | Decline, Declined | refuser |
| diff | Changes | changements |
| restore | Reopen | rouvrir |

- Project, version, history: same word in code and on screen.
- Save, reopen, bring it into the Original Mix. Not commit, merge, push, checkout.
- Short sentences that say what happens: "V14 is safe. Reopen it anytime from FL Studio."
- Empty states say what to do: "No projects yet. Save in FL Studio and it shows up here."

The full glossary is in [SPECIFICATION.md §19](./SPECIFICATION.md#19--glossary).

## Adding a component

1. Put it in `frontend/components/ui`, with a test next to it.
2. Add it to `frontend/app/kit/KitShowcase.tsx`. The kit test fails until you do.
3. If it changes a rule above, update this file.
