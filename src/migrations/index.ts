import * as migration_20260908_162748_baseline_postgres from './20260908_162748_baseline_postgres';
import * as migration_20261212_093201_structured_recipes_capture from './20261212_093201_structured_recipes_capture';
import * as migration_20261212_104146_private_release from './20261212_104146_private_release';
import * as migration_20261212_194156_member_access_key_source from './20261212_194156_member_access_key_source';
import * as migration_20261212_200347_course_cuisine_presets from './20261212_200347_course_cuisine_presets';
import * as migration_20261212_204501_cook_soon_votes_and_meal_plan from './20261212_204501_cook_soon_votes_and_meal_plan';
import * as migration_20261212_205044_discovery_sources_creator_websites from './20261212_205044_discovery_sources_creator_websites';
import * as migration_20261212_210148_estimates_and_occasion from './20261212_210148_estimates_and_occasion';
import * as migration_20261213_100609_share_tokens from './20261213_100609_share_tokens';
import * as migration_20261213_102017_stored_video from './20261213_102017_stored_video';
import * as migration_20261213_125637_instagram_playback from './20261213_125637_instagram_playback';
import * as migration_20261213_185114_video_read_at from './20261213_185114_video_read_at';
import * as migration_20261213_202140_recipe_folders from './20261213_202140_recipe_folders';
import * as migration_20261213_205536_recipe_translations from './20261213_205536_recipe_translations';
import * as migration_20261223_161527_wine_collection from './20261223_161527_wine_collection';
import * as migration_20261227_101846_recipe_translation_queued_at from './20261227_101846_recipe_translation_queued_at';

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
    up: migration_20261212_204501_cook_soon_votes_and_meal_plan.up,
    down: migration_20261212_204501_cook_soon_votes_and_meal_plan.down,
    name: '20261212_204501_cook_soon_votes_and_meal_plan',
  },
  {
    up: migration_20261212_205044_discovery_sources_creator_websites.up,
    down: migration_20261212_205044_discovery_sources_creator_websites.down,
    name: '20261212_205044_discovery_sources_creator_websites',
  },
  {
    up: migration_20261212_210148_estimates_and_occasion.up,
    down: migration_20261212_210148_estimates_and_occasion.down,
    name: '20261212_210148_estimates_and_occasion',
  },
  {
    up: migration_20261213_100609_share_tokens.up,
    down: migration_20261213_100609_share_tokens.down,
    name: '20261213_100609_share_tokens',
  },
  {
    up: migration_20261213_102017_stored_video.up,
    down: migration_20261213_102017_stored_video.down,
    name: '20261213_102017_stored_video',
  },
  {
    up: migration_20261213_125637_instagram_playback.up,
    down: migration_20261213_125637_instagram_playback.down,
    name: '20261213_125637_instagram_playback',
  },
  {
    up: migration_20261213_185114_video_read_at.up,
    down: migration_20261213_185114_video_read_at.down,
    name: '20261213_185114_video_read_at',
  },
  {
    up: migration_20261213_202140_recipe_folders.up,
    down: migration_20261213_202140_recipe_folders.down,
    name: '20261213_202140_recipe_folders',
  },
  {
    up: migration_20261213_205536_recipe_translations.up,
    down: migration_20261213_205536_recipe_translations.down,
    name: '20261213_205536_recipe_translations',
  },
  {
    up: migration_20261223_161527_wine_collection.up,
    down: migration_20261223_161527_wine_collection.down,
    name: '20261223_161527_wine_collection',
  },
  {
    up: migration_20261227_101846_recipe_translation_queued_at.up,
    down: migration_20261227_101846_recipe_translation_queued_at.down,
    name: '20261227_101846_recipe_translation_queued_at'
  },
];
