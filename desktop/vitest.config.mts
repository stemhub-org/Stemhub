import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { rendererAliases, rendererDedupe, rendererDefine } from "./renderer.config";

export default defineConfig({
    plugins: [react()],
    resolve: { alias: rendererAliases, dedupe: rendererDedupe },
    define: rendererDefine({}),
    test: {
        environment: "jsdom",
        setupFiles: ["./vitest.setup.ts"],
        include: ["src/**/*.test.{ts,tsx}"],
        coverage: {
            include: ["src/**/*.{ts,tsx}"],
            // Entry files: they only plug the others into Electron and the page.
            exclude: ["src/main/index.ts", "src/main/config.ts", "src/renderer/main.tsx"],
            reporter: ["text"],
            thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
        },
    },
});
