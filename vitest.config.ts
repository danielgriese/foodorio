import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Agent worktrees hold copies of the suite; do not run them here.
    exclude: [...configDefaults.exclude, ".claude/worktrees/**"],
    globalSetup: ["./tests/integration/global-setup.ts"],
  },
});
