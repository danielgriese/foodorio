import path from "node:path";

import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // The same aliases as tsconfig.json, for modules that use them
    // (the Capture workflow steps import @payload-config).
    alias: {
      "@payload-config": path.resolve(import.meta.dirname, "src/payload.config.ts"),
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    // Agent worktrees hold copies of the suite; do not run them here.
    exclude: [...configDefaults.exclude, ".claude/worktrees/**"],
    globalSetup: ["./tests/integration/global-setup.ts"],
    // Bound Postgres connections per run: at most 6 test files at once,
    // 3 connections each. The local server (max_connections = 100) is shared
    // with dev servers and other checkouts. Without these caps one run used
    // up to 99 connections and failed random tests with
    // "sorry, too many clients already". 6 workers run as fast as the default.
    maxWorkers: 6,
    env: {
      // Each test file opens its own Payload pool (pg default: 10).
      DATABASE_POOL_MAX: "3",
      // A local .env can hold the real GCS_* values (scripts/set-gcs-env.sh).
      // Blank the bucket so no test stores Media or videos in the real
      // bucket; .env loading does not override a variable that is set.
      GCS_BUCKET: "",
      // Likewise: no test calls the real video download service.
      VIDEO_DOWNLOADER_URL: "",
      // Likewise: no test calls the real Gemini models.
      GOOGLE_GENERATIVE_AI_API_KEY: "",
    },
  },
});
