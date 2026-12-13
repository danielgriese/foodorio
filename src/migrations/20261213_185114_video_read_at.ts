import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sources" ADD COLUMN "video_read_at" timestamp(3) with time zone;
  ALTER TABLE "capture_drafts" ADD COLUMN "video_read_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sources" DROP COLUMN "video_read_at";
  ALTER TABLE "capture_drafts" DROP COLUMN "video_read_at";`)
}
