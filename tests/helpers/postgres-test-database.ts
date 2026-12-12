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

export async function createPostgresTestDatabase(prefix: string) {
  const databaseName = `${prefix}_${randomUUID().replaceAll("-", "_")}`;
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

export async function cleanupIntegrationTestDatabases() {
  const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  const databases = await admin.query<{ datname: string }>(
    "SELECT datname FROM pg_database WHERE datname ~ '^foodorio_(cookings|security|provisioning|home_provisioning|members|judgments|recipe_library|capture|curation)_test_[a-f0-9_]+$'",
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
