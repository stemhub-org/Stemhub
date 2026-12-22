import { setDefaultResultOrder } from "node:dns";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { FRONTEND_DIR, rendererAliases, mainDefine, rendererDedupe, rendererDefine } from "./renderer.config";

// "localhost" as 127.0.0.1 for the dev server, where the app window looks for it
// (Node would otherwise listen on ::1 only, on Windows).
setDefaultResultOrder("ipv4first");

export default defineConfig({
    main: {
        define: mainDefine(process.env),
        build: { outDir: "out/main" },
    },
    preload: {
        build: { outDir: "out/preload" },
    },
    renderer: {
        root: resolve(__dirname, "src/renderer"),
        plugins: [react(), tailwindcss()],
        resolve: { alias: rendererAliases, dedupe: rendererDedupe },
        define: rendererDefine(process.env),
        // the backend allows this origin (CORS, backend/src/stemhub/main.py); the pages live in frontend/
        server: { port: 5173, strictPort: true, fs: { allow: [__dirname, FRONTEND_DIR] } },
        build: {
            outDir: resolve(__dirname, "out/renderer"),
            rollupOptions: { input: resolve(__dirname, "src/renderer/index.html") },
        },
    },
});
