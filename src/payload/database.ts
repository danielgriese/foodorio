import { postgresAdapter } from "@payloadcms/db-postgres";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be configured");
}

// Optional cap on open connections per process. The integration suite sets it,
// because its test files share one Postgres server with max_connections = 100.
const poolMax = process.env.DATABASE_POOL_MAX
  ? Number(process.env.DATABASE_POOL_MAX)
  : undefined;

export const databaseAdapter = postgresAdapter({
  pool: {
    connectionString: databaseUrl,
    max: poolMax,
  },
  push: process.env.NODE_ENV !== "production",
});
