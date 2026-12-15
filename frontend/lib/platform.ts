// The same pages run on the website and in the StemHub desktop app, whose
// build sets NEXT_PUBLIC_PLATFORM to "desktop" (stemhub-org/stemhub-desktop, renderer.config.ts).
export const IS_DESKTOP = process.env.NEXT_PUBLIC_PLATFORM === "desktop";
