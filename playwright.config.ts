import { pathToFileURL } from "node:url";

import { defineConfig } from "@playwright/test";

import { browserTestDatabaseName, fixedPostgresTestDatabaseUrl } from "./tests/helpers/postgres-test-database";

const browserTestPort = process.env.BROWSER_TEST_PORT ?? "3000";
const browserTestOrigin = `http://127.0.0.1:${browserTestPort}`;
// The dev server answers Gemini and Instagram calls itself
// (tests/browser/fake-outside.mjs), so those Captures are deterministic and
// no such call leaves the machine.
const fakeOutside = pathToFileURL(`${import.meta.dirname}/tests/browser/fake-outside.mjs`).href;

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
      `npx tsx tests/browser/global-setup.ts && npx payload run tests/browser/create-test-operator.ts && npm run provision:trial && npm run dev -- --hostname 127.0.0.1 --port ${browserTestPort}`,
    url: browserTestOrigin,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: fixedPostgresTestDatabaseUrl(browserTestDatabaseName()),
      BROWSER_TEST_FAKE_OUTSIDE: "true",
      GOOGLE_GENERATIVE_AI_API_KEY: "browser-test-fake-model",
      NODE_OPTIONS: `--import ${fakeOutside}`,
      APP_ORIGIN: browserTestOrigin,
      NEXT_PUBLIC_APP_URL: browserTestOrigin,
      PAYLOAD_SECRET: "ticket-22-browser-test-secret",
      SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS: "true",
      TRIAL_MEMBER_ALEX_ACCESS_KEY: "browser-access-alex",
      TRIAL_MEMBER_SAM_ACCESS_KEY: "browser-access-sam",
    },
  },
});
