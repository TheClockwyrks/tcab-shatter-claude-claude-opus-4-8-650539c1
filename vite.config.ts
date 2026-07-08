import { defineConfig } from "vite";

// Relative base so the built site runs when served at the root of any static
// host. Output goes to dist/ (the default) with index.html at its root.
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    target: "es2020",
    assetsInlineLimit: 0,
  },
});
