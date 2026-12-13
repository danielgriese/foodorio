import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sources" ADD COLUMN "video_url" varchar;
  ALTER TABLE "sources" ADD COLUMN "video_storage_key" varchar;
  ALTER TABLE "sources" ADD COLUMN "video_bytes" numeric;
  ALTER TABLE "sources" ADD COLUMN "video_duration_seconds" numeric;
  ALTER TABLE "sources" ADD COLUMN "video_fetched_at" timestamp(3) with time zone;
  ALTER TABLE "capture_drafts" ADD COLUMN "video_url" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "video_storage_key" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "video_bytes" numeric;
  ALTER TABLE "capture_drafts" ADD COLUMN "video_duration_seconds" numeric;
  ALTER TABLE "capture_drafts" ADD COLUMN "video_fetched_at" timestamp(3) with time zone;
  CREATE INDEX "sources_video_storage_key_idx" ON "sources" USING btree ("video_storage_key");
  CREATE INDEX "capture_drafts_video_storage_key_idx" ON "capture_drafts" USING btree ("video_storage_key");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "sources_video_storage_key_idx";
  DROP INDEX "capture_drafts_video_storage_key_idx";
  ALTER TABLE "sources" DROP COLUMN "video_url";
  ALTER TABLE "sources" DROP COLUMN "video_storage_key";
  ALTER TABLE "sources" DROP COLUMN "video_bytes";
  ALTER TABLE "sources" DROP COLUMN "video_duration_seconds";
  ALTER TABLE "sources" DROP COLUMN "video_fetched_at";
  ALTER TABLE "capture_drafts" DROP COLUMN "video_url";
  ALTER TABLE "capture_drafts" DROP COLUMN "video_storage_key";
  ALTER TABLE "capture_drafts" DROP COLUMN "video_bytes";
  ALTER TABLE "capture_drafts" DROP COLUMN "video_duration_seconds";
  ALTER TABLE "capture_drafts" DROP COLUMN "video_fetched_at";`)
}
