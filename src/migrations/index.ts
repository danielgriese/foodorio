import * as migration_20260908_162748_baseline_postgres from './20260908_162748_baseline_postgres';
import * as migration_20261212_093201_structured_recipes_capture from './20261212_093201_structured_recipes_capture';
import * as migration_20261212_104146_private_release from './20261212_104146_private_release';

export const migrations = [
  {
    up: migration_20260908_162748_baseline_postgres.up,
    down: migration_20260908_162748_baseline_postgres.down,
    name: '20260908_162748_baseline_postgres',
  },
  {
    up: migration_20261212_093201_structured_recipes_capture.up,
    down: migration_20261212_093201_structured_recipes_capture.down,
    name: '20261212_093201_structured_recipes_capture',
  },
  {
    up: migration_20261212_104146_private_release.up,
    down: migration_20261212_104146_private_release.down,
    name: '20261212_104146_private_release'
  },
];
