// How the renderer reaches the web app's code, shared by the app build
// (electron.vite.config.ts) and the tests (vitest.config.mts).
import { resolve } from "node:path";

export const FRONTEND_DIR = resolve(__dirname, "../frontend");

/**
 * `@/…` is the frontend's own alias, so its files import each other unchanged.
 * Next.js is not in the app: its link and navigation modules are replaced by
 * adapters on React Router. So is the module that keeps the access token: the
 * app core has it.
 */
export const rendererAliases = [
    { find: /^@\/lib\/authToken$/, replacement: resolve(__dirname, "src/renderer/authToken.ts") },
    { find: /^@\//, replacement: `${FRONTEND_DIR}/` },
    { find: /^next\/link$/, replacement: resolve(__dirname, "src/renderer/next/link.tsx") },
    { find: /^next\/navigation$/, replacement: resolve(__dirname, "src/renderer/next/navigation.ts") },
];

/**
 * The frontend's files sit outside this package and would otherwise look for
 * their dependencies in frontend/node_modules: these always come from here,
 * so there is a single React.
 */
export const rendererDedupe = [
    "react",
    "react-dom",
    "@tanstack/react-query",
    "@zxcvbn-ts/core",
    "@zxcvbn-ts/language-common",
    "@zxcvbn-ts/language-en",
    "framer-motion",
    "lenis",
    "lucide-react",
    "next-themes",
    "recharts",
];

const apiUrl = (env: NodeJS.ProcessEnv) => env.STEMHUB_API_URL ?? "http://localhost:8000";
const siteUrl = (env: NodeJS.ProcessEnv) => env.STEMHUB_SITE_URL ?? "https://stemhub.fr";

/** The same addresses for the app core, filled in at build time too. */
export function mainDefine(env: NodeJS.ProcessEnv): Record<string, string> {
    return {
        "process.env.STEMHUB_API_URL": JSON.stringify(apiUrl(env)),
        "process.env.STEMHUB_SITE_URL": JSON.stringify(siteUrl(env)),
    };
}

/** The NEXT_PUBLIC_ settings the frontend reads, filled in at build time. */
export function rendererDefine(env: NodeJS.ProcessEnv): Record<string, string> {
    return {
        "process.env.NEXT_PUBLIC_API_URL": JSON.stringify(apiUrl(env)),
        "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify(siteUrl(env)),
        "process.env.NEXT_PUBLIC_PLATFORM": JSON.stringify("desktop"),
    };
}
