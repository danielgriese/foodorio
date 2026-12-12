import { cleanupIntegrationTestDatabases } from "../helpers/postgres-test-database";

export default async function setup() {
  await cleanupIntegrationTestDatabases();
  return cleanupIntegrationTestDatabases;
}
