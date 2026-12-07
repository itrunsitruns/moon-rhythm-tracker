import { defineConfig } from "vitest/config";

// Test-only config, kept separate from vite.config.js so the PWA plugin
// does not run during tests.
export default defineConfig({
  test: {
    environment: "jsdom",
  },
});
