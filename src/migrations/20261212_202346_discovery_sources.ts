import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "recipes_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"sources_id" integer
  );
  
  ALTER TABLE "sources" ADD COLUMN "creator_handle" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "linked_url" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "linked_normalized_url" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "linked_content" boolean DEFAULT false;
  ALTER TABLE "capture_drafts" ADD COLUMN "creator_handle" varchar;
  ALTER TABLE "recipes_rels" ADD CONSTRAINT "recipes_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipes_rels" ADD CONSTRAINT "recipes_rels_sources_fk" FOREIGN KEY ("sources_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "recipes_rels_order_idx" ON "recipes_rels" USING btree ("order");
  CREATE INDEX "recipes_rels_parent_idx" ON "recipes_rels" USING btree ("parent_id");
  CREATE INDEX "recipes_rels_path_idx" ON "recipes_rels" USING btree ("path");
  CREATE INDEX "recipes_rels_sources_id_idx" ON "recipes_rels" USING btree ("sources_id");
  CREATE INDEX "capture_drafts_linked_normalized_url_idx" ON "capture_drafts" USING btree ("linked_normalized_url");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "recipes_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "recipes_rels" CASCADE;
  DROP INDEX "capture_drafts_linked_normalized_url_idx";
  ALTER TABLE "sources" DROP COLUMN "creator_handle";
  ALTER TABLE "capture_drafts" DROP COLUMN "linked_url";
  ALTER TABLE "capture_drafts" DROP COLUMN "linked_normalized_url";
  ALTER TABLE "capture_drafts" DROP COLUMN "linked_content";
  ALTER TABLE "capture_drafts" DROP COLUMN "creator_handle";`)
}
