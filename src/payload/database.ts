import { postgresAdapter } from "@payloadcms/db-postgres";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be configured");
}

export const databaseAdapter = postgresAdapter({
  pool: {
    connectionString: databaseUrl,
  },
  push: process.env.NODE_ENV !== "production",
});
