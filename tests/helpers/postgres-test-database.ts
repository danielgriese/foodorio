import { randomUUID } from "node:crypto";

import nextEnv from "@next/env";
import pg from "pg";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

function databaseUrl(databaseName: string) {
  const configuredUrl = process.env.DATABASE_URL;
  if (!configuredUrl) {
    throw new Error("DATABASE_URL must be configured for Postgres tests");
  }

  const url = new URL(configuredUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function adminDatabaseUrl() {
  return databaseUrl("postgres");
}

export async function assertPostgresAnswers() {
  const admin = new pg.Client({
    connectionString: adminDatabaseUrl(),
    connectionTimeoutMillis: 5000,
  });
  try {
    await admin.connect();
    await admin.query("select 1");
  } catch (error) {
    const url = new URL(adminDatabaseUrl());
    throw new Error(
      `Postgres at ${url.hostname}:${url.port || "5432"} does not answer within 5 s. ` +
        "Start the local Postgres (Docker) and run the suite again.",
      { cause: error },
    );
  } finally {
    await admin.end().catch(() => undefined);
  }
}

// The integration global setup sets one id per `vitest run`. Database names
// carry it, so cleanup drops only this run's databases and never those of a
// suite that runs at the same time from another checkout.
const runIdVariable = "FOODORIO_TEST_RUN_ID";

export function startIntegrationTestRun() {
  const runId = randomUUID().replaceAll("-", "").slice(0, 12);
  process.env[runIdVariable] = runId;
  return runId;
}

function integrationTestRunId() {
  const runId = process.env[runIdVariable];
  if (!runId || !/^[a-f0-9]{12}$/.test(runId)) {
    throw new Error(
      `${runIdVariable} is not set. Run the suite through vitest so its global setup runs.`,
    );
  }
  return runId;
}

export async function createPostgresTestDatabase(prefix: string) {
  // Postgres cuts names at 63 bytes: the longest prefix (31) + 3 + 12 + 12 + 2
  // fits. The non-hex "run" marker keeps the names out of the broad
  // `_test_[a-f0-9_]+$` cleanup that older checkouts of this suite still run.
  const random = randomUUID().replaceAll("-", "").slice(0, 12);
  const databaseName = `${prefix}_run${integrationTestRunId()}_${random}`;
  const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${databaseName}"`);
  await admin.end();

  const url = databaseUrl(databaseName);
  process.env.DATABASE_URL = url;

  return {
    async drop() {
      const cleanup = new pg.Client({ connectionString: adminDatabaseUrl() });
      await cleanup.connect();
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const active = await cleanup.query<{ count: string }>(
          "SELECT count(*) FROM pg_stat_activity WHERE datname = $1",
          [databaseName],
        );
        if (active.rows[0]?.count === "0") break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await cleanup.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
      await cleanup.end();
    },
    url,
  };
}

export function fixedPostgresTestDatabaseUrl(databaseName: string) {
  if (!/^[a-z0-9_]+$/.test(databaseName)) {
    throw new Error("Test database names may contain only lowercase letters, digits, and underscores");
  }
  return databaseUrl(databaseName);
}

/**
 * The database of one browser suite run. The port is part of the name: suites
 * that run at the same time from several checkouts need different ports, so
 * they never drop or share each other's database.
 */
export function browserTestDatabaseName() {
  return `foodorio_browser_test_${process.env.BROWSER_TEST_PORT ?? "3000"}`;
}

export async function recreateFixedPostgresTestDatabase(databaseName: string) {
  const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  await admin.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1",
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
  await admin.query(`CREATE DATABASE "${databaseName}"`);
  await admin.end();
}

export async function dropFixedPostgresTestDatabase(databaseName: string) {
  const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  await admin.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1",
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
  await admin.end();
}

export async function cleanupIntegrationTestDatabases(runId: string) {
  const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  const databases = await admin.query<{ datname: string }>(
    "SELECT datname FROM pg_database WHERE datname ~ ('^foodorio_[a-z_]+_test_run' || $1 || '_[a-f0-9]+$')",
    [runId],
  );
  for (const { datname } of databases.rows) {
    await admin.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1",
      [datname],
    );
    await admin.query(`DROP DATABASE "${datname}"`);
  }
  await admin.end();
}
