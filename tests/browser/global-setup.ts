import {
  browserTestDatabaseName,
  recreateFixedPostgresTestDatabase,
} from "../helpers/postgres-test-database";

// Playwright starts config.webServer before globalSetup, so recreating the
// database here would wipe what the web server command provisioned. The web
// server command runs this file directly instead (see playwright.config.ts).
await recreateFixedPostgresTestDatabase(browserTestDatabaseName());
