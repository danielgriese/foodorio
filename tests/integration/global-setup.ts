import {
  cleanupIntegrationTestDatabases,
  startIntegrationTestRun,
} from "../helpers/postgres-test-database";

export default function setup() {
  const runId = startIntegrationTestRun();
  return () => cleanupIntegrationTestDatabases(runId);
}
