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
| `npm test` | Tests (Vitest) |
| `npm run typecheck` | TypeScript, this package and the web app's files it imports |

Settings, read when the app is built or started:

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

## Main process

`src/main/index.ts` opens the window. Once built, the app is served from `app://stemhub` (`src/main/routes.ts`), which the backend allows (CORS, `backend/src/stemhub/main.py`), with a content security policy. Links that open a new window or leave the app open in the browser; file: and javascript: links open nothing.
