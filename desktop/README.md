# StemHub desktop app

The StemHub desktop app, in Electron, for macOS and Windows (see the [specification](../docs/SPECIFICATION.md), §6 and §8). For now it has the web app's signed-in pages and its sign-in pages; saving, restoring and following the DAW's project folders come next.

## Run it

You need Node 26 (as the web app) and the StemHub backend running (`docker compose up` at the root of the repository).

```bash
cd desktop
npm ci
npm run dev
```

`npm ci` also downloads Electron itself.

The app opens on the dashboard, or on the login page when you are signed out.

| Command | What it does |
|---------|--------------|
| `npm run dev` | The app, with the renderer reloading as you edit the web app's pages |
| `npm run build` | Builds the app into `out/` |
| `npm start` | Runs the built app |
| `npm test` | Tests (Vitest); `npm run test:coverage` also checks that 80% of the code is covered |
| `npm run typecheck` | TypeScript, this package and the web app's files it imports |

Settings, written into the app when it is built (or started with `npm run dev`):

| Variable | Default | |
|----------|---------|---|
| `STEMHUB_API_URL` | `http://localhost:8000` | The API the app calls |
| `STEMHUB_SITE_URL` | `https://stemhub.fr` | The website, where the pages the app doesn't have open |

## How the pages are shared with the web

The app does not copy the web app's pages: the renderer imports them from `frontend/app` with the frontend's `@/` alias (`renderer.config.ts`). A fix to a page shows up on the website and in the app.

- **Next.js is not in the app.** `next/link` and `next/navigation` are replaced by adapters on React Router (`src/renderer/next/`), so `Link`, `useRouter`, `usePathname` and `useSearchParams` work as in Next.js.
- **Same paths as the website.** `src/renderer/routes.tsx` puts each page and its layout on its web path (`/dashboard`, `/projects?id=…`). The landing redirects to the dashboard; beta, terms and privacy open in the browser.
- **One copy of each dependency.** The web app's files take their dependencies from this package (`rendererDedupe`), so add a dependency the pages use here too.
- **The web's styles.** `src/renderer/styles.css` imports `frontend/app/globals.css` and declares the fonts the web loads with `next/font`.
- **What differs.** A page can check `IS_DESKTOP` (`frontend/lib/platform.ts`). Only the sign-in pages do, to hide Google sign-in, which needs the browser.

## App core

The main process (`src/main/`) does the work, with or without a window open. The pages only reach it through `window.stemhub` (`src/shared/bridge.ts`, exposed by `src/preload/`).

- **`index.ts`** opens the window. Once built, the app is served from `app://stemhub` (`routes.ts`), which the backend allows (CORS, `backend/src/stemhub/main.py`), with a content security policy. Links that open a new window or leave the app open in the browser; file: and javascript: links open nothing.
- **`session.ts`** keeps the access token, for the pages and the core alike. The web app's `lib/authToken.ts` is replaced by `src/renderer/authToken.ts`, so signing in or out on the web's pages does it for the whole app. "Remember me" writes the token to the user's app data, encrypted by the system (Keychain, DPAPI).
- **One app at a time**: opening it again shows the window it already has.
- **`api/`** is the StemHub API as the core uses it: `client.ts` has one typed function per call, `schemas.ts` checks the answers, and `errors.ts` says what went wrong and whether trying again may help. It never retries by itself.
- **`daws/`** holds one module per DAW (`daw.ts` is what the rest of the core knows of it). No other folder names a DAW.
- **`saves/`** makes a version in two halves. `prepare.ts` picks the files (the audio and MIDI files of the project's folder, plus the samples it uses from elsewhere), copies them into the app's data and records the save. `send.ts` uploads what the server doesn't have and creates the version; after a failure, it can be run again. `queue.ts` runs both for every save, online or not: it keeps their order, tries again, goes on after a restart, and puts a save on a new branch when someone saved on its own since.
- **`workingCopies.ts`** records which version each project file of this computer holds, so a save knows what it builds on. `pluginRecord.ts` adds what the plugin recorded, without changing the plugin's file.
- **`core.ts`** puts these together, and `index.ts` plugs it into Electron.
- **`restores/`** brings a version back in a new folder, hidden until it is complete; the user's files are never touched. Every file is checked, and those already on the computer aren't downloaded again. The DAW's module corrects the project's sample paths when the DAW would open other files. It also reads the versions saved by the plugin (`versionFiles.ts`).
- **`files/`** is what both share. Paths a version keeps must work on macOS and Windows, so `safePaths.ts` renames what either refuses, and `manifest.ts` applies the backend's rules (`backend/contracts/`).

## Test against a real backend

The `backend.test.ts` files (in `src/main/`) run against a real backend. They create accounts and projects there, so use a throwaway one:

```bash
STEMHUB_TEST_API_URL=http://127.0.0.1:8000 npx vitest run backend.test.ts
```
