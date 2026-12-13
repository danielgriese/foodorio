import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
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
    },
  },
});
