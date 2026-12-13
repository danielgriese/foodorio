import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Agent worktrees hold copies of the suite; do not run them here.
    exclude: [...configDefaults.exclude, ".claude/worktrees/**"],
    globalSetup: ["./tests/integration/global-setup.ts"],
    env: {
      // Each test file opens its own Payload pool (default 10 connections).
      // 13 database test files at 10 each exhaust the shared server's
      // max_connections = 100 and fail random tests with
      // "sorry, too many clients already".
      DATABASE_POOL_MAX: "3",
    },
  },
});
