import * as migration_20260908_162748_baseline_postgres from './20260908_162748_baseline_postgres';
import * as migration_20261212_093201_structured_recipes_capture from './20261212_093201_structured_recipes_capture';
import * as migration_20261212_104146_private_release from './20261212_104146_private_release';
import * as migration_20261212_194156_member_access_key_source from './20261212_194156_member_access_key_source';
import * as migration_20261212_200347_course_cuisine_presets from './20261212_200347_course_cuisine_presets';
import * as migration_20261212_202346_discovery_sources from './20261212_202346_discovery_sources';
import * as migration_20261212_203640_creator_websites_link_search from './20261212_203640_creator_websites_link_search';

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
    name: '20261212_104146_private_release',
  },
  {
    up: migration_20261212_194156_member_access_key_source.up,
    down: migration_20261212_194156_member_access_key_source.down,
    name: '20261212_194156_member_access_key_source',
  },
  {
    up: migration_20261212_200347_course_cuisine_presets.up,
    down: migration_20261212_200347_course_cuisine_presets.down,
    name: '20261212_200347_course_cuisine_presets',
  },
  {
    up: migration_20261212_202346_discovery_sources.up,
    down: migration_20261212_202346_discovery_sources.down,
    name: '20261212_202346_discovery_sources',
  },
  {
    up: migration_20261212_203640_creator_websites_link_search.up,
    down: migration_20261212_203640_creator_websites_link_search.down,
    name: '20261212_203640_creator_websites_link_search'
  },
];
