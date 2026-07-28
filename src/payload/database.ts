import { sqliteAdapter } from "@payloadcms/db-sqlite";

/**
 * SQLite is the zero-infrastructure local default while the production database
 * is undecided. Keeping the adapter in this module makes a later move to
 * Postgres or MongoDB isolated from the rest of the Payload configuration.
 */
export const databaseAdapter = sqliteAdapter({
  client: {
    url: process.env.DATABASE_URL || "file:./foodorio.db",
  },
  transactionOptions: {},
});
