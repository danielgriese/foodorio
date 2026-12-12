import * as migration_20260908_162748_baseline_postgres from './20260908_162748_baseline_postgres';

export const migrations = [
  {
    up: migration_20260908_162748_baseline_postgres.up,
    down: migration_20260908_162748_baseline_postgres.down,
    name: '20260908_162748_baseline_postgres'
  },
];
