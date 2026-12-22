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
    },
});
