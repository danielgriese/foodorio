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
  },
});
