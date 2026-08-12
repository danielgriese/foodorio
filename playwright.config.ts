import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  globalTeardown: "./tests/browser/global-teardown.ts",
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "npx payload run tests/browser/create-test-operator.ts && npm run provision:trial && npm run dev -- --hostname 127.0.0.1",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "file:./foodorio-browser-test.db",
      APP_ORIGIN: "http://127.0.0.1:3000",
      NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
      PAYLOAD_SECRET: "ticket-22-browser-test-secret",
      SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS: "true",
      TRIAL_MEMBER_ALEX_ACCESS_KEY: "browser-access-alex",
      TRIAL_MEMBER_SAM_ACCESS_KEY: "browser-access-sam",
    },
  },
});
