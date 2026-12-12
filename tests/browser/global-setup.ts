import { recreateFixedPostgresTestDatabase } from "../helpers/postgres-test-database";

export default async function globalSetup() {
  await recreateFixedPostgresTestDatabase("foodorio_browser_test");
}
