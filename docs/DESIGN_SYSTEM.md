# Design System

This page documents StemHub's visual identity: logo, colours and type. For the components, which one to use and the rules on screen, see [FRONTEND_KIT.md](./FRONTEND_KIT.md) and the live kit at http://localhost:3000/kit.

---

## Logo

The logo ("Catch / Signal") is a figure catching three signal bars, next to the **STEMHUB®** wordmark set in Syne 800 uppercase, slightly spaced out, with the ® in Plus Jakarta Sans (Syne draws it as a flat oval). The site and the app show the same lockup: the bare figure on the left, then the wordmark, with no tile around the figure. It replaces the 2025 purple waveform logo.

In the web app, use the components in `frontend/app/components/BrandMark.tsx`:

| Component | Use |
|-----------|-----|
| `BrandFigure` | The figure alone, drawn in `currentColor` |
| `Wordmark` | The STEMHUB® wordmark |

The figure's geometry is shared with the plugin (`paintLogoMark` in `plugin/stemhub/Source/src/ui/PluginTheme.cpp`): never redraw, outline or separate it, and change both places together.

---

## Color Palette

The 2026 identity system uses three colours:

| Name | Hex | Usage |
|------|-----|-------|
| **Ink** | `#0A0A0A` | Text on Paper, dark surfaces, the accent on Paper |
| **Paper** | `#FFFFFF` | Light surfaces, text on Ink |
| **Lime** | `#C8FF00` | The accent on Ink, and text on Ink fills |

**Lime is never text on Paper** (1.0:1 contrast). On Paper it is decorative only (a glow, a chart fill, a tint behind Ink text).

They are Tailwind colours (`ink`, `paper`, `lime`, plus `ink-soft`, `ink-line`, `paper-soft`, `paper-line`) defined in `frontend/app/globals.css`. The landing page always renders on Paper and uses them directly.

### App theme tokens

The web app follows the system light/dark theme, so its components use themed tokens instead of the raw colours:

| Token | Light (Paper) | Dark (Ink) | Use it for |
|-------|---------------|------------|------------|
| `background` | `#FFFFFF` | `#0A0A0A` | Page background |
| `background-secondary` / `-tertiary` | `#F4F4F5` / `#E4E4E7` | `#121212` / `#1A1A1A` | Cards, panels, inputs |
| `foreground` | `#0A0A0A` | `#FFFFFF` | Text |
| `foreground-muted` | `#71717A` | `#8A8A8A` | Secondary text |
| `accent` | Ink | Lime | Active states, highlights, primary fills |
| `accent-foreground` | Lime | Ink | Text and icons on an `accent` fill |

Rules:
- A `bg-accent` fill always takes `text-accent-foreground`, never `text-white`.
- Never hard-code a hex colour or `rgba()` glow in a component: use the tokens, or `--shadow-glow-accent` for glows.
- The admin panel is a fixed Paper surface: it uses `ink` for text and accents and `lime` only on Ink fills.

---

## Typography

| Role | Font | Notes |
|------|------|-------|
| Display (titles) | Syne 700–800 | Uppercase on the landing page, tracking −4 % to −2 % |
| Body and UI | Plus Jakarta Sans | |
| Labels | Plus Jakarta Sans 700 | Uppercase |

Both fonts are self-hosted in `frontend/public/fonts` and exposed as `--font-syne` and `--font-jakarta`.

---

## Technical Implementation: SSR Hydration Resilience

Since StemHub uses Next.js, components that show browser-only values (the resolved theme, local storage, audio contexts) must render the same markup on the server and during hydration. Use the `useHydrated()` hook from `frontend/lib/useHydrated.ts`: it is `false` on the server and during hydration, `true` afterwards.

```tsx
const hydrated = useHydrated();
const isLight = hydrated && resolvedTheme === "light";
```

It is built on `useSyncExternalStore`, so it doesn't need a `setState` inside a mount effect (which the `react-hooks/set-state-in-effect` lint rule flags).

---

## Design Principles

The interface deliberately adopts patterns familiar to developers (a Git repository's branches, commits and pull requests) while replacing code-specific terminology and visuals with music production equivalents: project, version, variation, Original Mix, proposal, save, reopen (see the glossary in [SPECIFICATION.md §19](./SPECIFICATION.md#19--glossary)). The goal is to make the learning curve minimal for producers who already collaborate via Discord or WeTransfer, without requiring any knowledge of Git.
