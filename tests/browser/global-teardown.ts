import { dropFixedPostgresTestDatabase } from "../helpers/postgres-test-database";

export default async function globalTeardown() {
  await dropFixedPostgresTestDatabase("foodorio_browser_test");
}
