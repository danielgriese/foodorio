import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_sources_instagram_playback" AS ENUM('playable', 'linkOnly', 'notVideo');
  CREATE TYPE "public"."enum_capture_drafts_instagram_playback" AS ENUM('playable', 'linkOnly', 'notVideo');
  ALTER TABLE "sources" ADD COLUMN "instagram_playback" "enum_sources_instagram_playback";
  ALTER TABLE "capture_drafts" ADD COLUMN "instagram_playback" "enum_capture_drafts_instagram_playback";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sources" DROP COLUMN "instagram_playback";
  ALTER TABLE "capture_drafts" DROP COLUMN "instagram_playback";
  DROP TYPE "public"."enum_sources_instagram_playback";
  DROP TYPE "public"."enum_capture_drafts_instagram_playback";`)
}
