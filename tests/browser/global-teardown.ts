import { browserTestDatabaseName, dropFixedPostgresTestDatabase } from "../helpers/postgres-test-database";

export default async function globalTeardown() {
  await dropFixedPostgresTestDatabase(browserTestDatabaseName());
}
