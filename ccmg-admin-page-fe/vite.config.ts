/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

// Client-side SPA (React Router). Absolute `src/`-rooted imports resolve via vite-tsconfig-paths
// (reads tsconfig baseUrl). Dev server on 3001 to avoid clashing with mini-app.
export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  server: { port: 3001 },
  preview: { port: 3001 },
  build: { target: "es2020", outDir: "dist" },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    css: false,
  },
});
