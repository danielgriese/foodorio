import {
  assertPostgresAnswers,
  cleanupIntegrationTestDatabases,
  startIntegrationTestRun,
} from "../helpers/postgres-test-database";

export default async function setup() {
  // Without this check a stopped Postgres makes every test file hang.
  await assertPostgresAnswers();
  const runId = startIntegrationTestRun();
  return () => cleanupIntegrationTestDatabases(runId);
}
