import { defineConfig } from "@playwright/test";

const browserTestPort = process.env.BROWSER_TEST_PORT ?? "3000";
const browserTestOrigin = `http://127.0.0.1:${browserTestPort}`;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  globalTeardown: "./tests/browser/global-teardown.ts",
  use: {
    baseURL: browserTestOrigin,
    hasTouch: true,
    isMobile: true,
    trace: "retain-on-failure",
    viewport: { height: 844, width: 390 },
  },
  webServer: {
    command:
      `npx payload run tests/browser/create-test-operator.ts && npm run provision:trial && npm run dev -- --hostname 127.0.0.1 --port ${browserTestPort}`,
    url: browserTestOrigin,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "file:./foodorio-browser-test.db",
      APP_ORIGIN: browserTestOrigin,
      NEXT_PUBLIC_APP_URL: browserTestOrigin,
      PAYLOAD_SECRET: "ticket-22-browser-test-secret",
      SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS: "true",
      TRIAL_MEMBER_ALEX_ACCESS_KEY: "browser-access-alex",
      TRIAL_MEMBER_SAM_ACCESS_KEY: "browser-access-sam",
    },
  },
});
